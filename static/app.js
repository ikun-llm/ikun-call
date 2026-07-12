// =============================================
//  ikun-call  ·  Always-on voice chat
// =============================================

var State = { IDLE:"idle", CONNECTING:"connecting", CONNECTED:"connected",
              LISTENING:"listening", PROCESSING:"processing", SPEAKING:"speaking" };

var state = State.IDLE;
var ws = null, recognition = null, currentAudio = null, currentSpeech = null;
var callStartTime = null, timerInterval = null;
var waveformRAF = null, wavePhase = 0, waveAmplitude = 0, waveTargetAmp = 0;
var muted = false, transcriptExpanded = true, pendingRestart = false;

// DOM
var $ = function(id){ return document.getElementById(id) };
var idleScreen=$("idle-screen"), callScreen=$("call-screen");
var callBtn=$("call-btn"), micBtn=$("mic-btn"), hangupBtn=$("hangup-btn");
var micLabel=$("mic-label"), statusText=$("status-text");
var ringA=$("ring-a"), ringB=$("ring-b");
var transcript=$("transcript"), transcriptPanel=$("transcript-panel");
var transcriptToggle=$("transcript-toggle"), subtitleBtn=$("subtitle-btn");
var ringAudio=$("ring-audio"), connectAudio=$("connect-audio");
var callTimer=$("call-timer"), liveSubtitle=$("live-subtitle");
var waveCanvas=$("waveform-canvas"), waveCtx=waveCanvas.getContext("2d");

// ---- State Machine ----
function setState(s){
    state = s;
    document.body.className = "s-" + s;
    updateUI();
    if(s === State.CONNECTED && !muted){
        setTimeout(function(){ if(state===State.CONNECTED && !muted) autoListen(); }, 400);
    }
}

function updateUI(){
    idleScreen.classList.toggle("active", state===State.IDLE);
    callScreen.classList.toggle("active", state!==State.IDLE);

    // rings
    var rc=["pulse","speak","think"];
    rc.forEach(function(c){ringA.classList.remove(c);ringB.classList.remove(c)});
    if(state===State.LISTENING){ringA.classList.add("pulse");ringB.classList.add("pulse")}
    else if(state===State.SPEAKING){ringA.classList.add("speak");ringB.classList.add("speak")}
    else if(state===State.PROCESSING){ringA.classList.add("think");ringB.classList.add("think")}

    // waveform
    if(state===State.SPEAKING||state===State.LISTENING){waveCanvas.classList.add("active");startWave()}
    else{waveCanvas.classList.remove("active");stopWave()}

    // mic btn
    micBtn.disabled=(state===State.IDLE||state===State.CONNECTING);
    micBtn.classList.toggle("muted", muted);
    micBtn.classList.toggle("listening", state===State.LISTENING && !muted);
    micLabel.textContent = muted ? "已静音" : (state===State.LISTENING ? "聆听中" : "麦克风");

    // live subtitle
    if(state!==State.LISTENING && state!==State.PROCESSING){
        liveSubtitle.classList.remove("visible");
    }

    // status
    var m={};
    m[State.CONNECTING]="正在连接...";
    m[State.CONNECTED]=muted?"已静音":"通话中";
    m[State.LISTENING]="聆听中...";
    m[State.PROCESSING]="思考中...";
    m[State.SPEAKING]="回复中";
    statusText.textContent=m[state]||"";
}

// ---- Timer ----
function startTimer(){callStartTime=Date.now();timerInterval=setInterval(tickTimer,1000);tickTimer()}
function stopTimer(){clearInterval(timerInterval);timerInterval=null;callTimer.textContent="00:00"}
function tickTimer(){
    if(!callStartTime)return;
    var e=Math.floor((Date.now()-callStartTime)/1000);
    callTimer.textContent=String(Math.floor(e/60)).padStart(2,"0")+":"+String(e%60).padStart(2,"0");
}

// ---- Waveform ----
function startWave(){if(waveformRAF)return;waveTargetAmp=state===State.SPEAKING?.7:.4;drawWave()}
function stopWave(){waveTargetAmp=0}
function drawWave(){
    waveformRAF=requestAnimationFrame(drawWave);
    waveAmplitude+=(waveTargetAmp-waveAmplitude)*.08;
    if(waveAmplitude<.01&&waveTargetAmp===0){cancelAnimationFrame(waveformRAF);waveformRAF=null;waveCtx.clearRect(0,0,waveCanvas.width,waveCanvas.height);return}
    var W=waveCanvas.width,H=waveCanvas.height,cx=W/2,cy=H/2;
    var baseR=Math.min(W,H)*.26, bars=56, bw=2;
    waveCtx.clearRect(0,0,W,H);
    wavePhase+=.035;
    for(var i=0;i<bars;i++){
        var a=(i/bars)*Math.PI*2;
        var n=Math.sin(a*3+wavePhase)*.35+Math.sin(a*7-wavePhase*1.3)*.3+Math.sin(a*13+wavePhase*.6)*.2+Math.random()*.15;
        var len=(6+n*20)*waveAmplitude;
        var x1=cx+Math.cos(a)*(baseR+3),y1=cy+Math.sin(a)*(baseR+3);
        var x2=cx+Math.cos(a)*(baseR+3+len),y2=cy+Math.sin(a)*(baseR+3+len);
        var hue=state===State.SPEAKING?160:265;
        var al=(.25+n*.4)*waveAmplitude;
        waveCtx.beginPath();waveCtx.moveTo(x1,y1);waveCtx.lineTo(x2,y2);
        waveCtx.strokeStyle="hsla("+hue+",60%,72%,"+al+")";
        waveCtx.lineWidth=bw;waveCtx.lineCap="round";waveCtx.stroke();
    }
}

// ---- Transcript toggle ----
transcriptToggle.addEventListener("click",function(){
    transcriptExpanded=!transcriptExpanded;
    transcriptPanel.classList.toggle("collapsed",!transcriptExpanded);
    subtitleBtn.classList.toggle("active",transcriptExpanded);
});
subtitleBtn.addEventListener("click",function(){
    transcriptExpanded=!transcriptExpanded;
    transcriptPanel.classList.toggle("collapsed",!transcriptExpanded);
    subtitleBtn.classList.toggle("active",transcriptExpanded);
});
subtitleBtn.classList.add("active"); // default on

// ---- WebSocket ----
function connectWS(){
    var p=location.protocol==="https:"?"wss:":"ws:";
    ws=new WebSocket(p+"//"+location.host+"/ws");
    ws.onopen=function(){
        ringAudio.pause();ringAudio.currentTime=0;
        try{connectAudio.play()}catch(_){}
        startTimer();setState(State.CONNECTED);
    };
    ws.onmessage=function(ev){
        var m=JSON.parse(ev.data);
        if(m.type==="status"&&m.status==="thinking") setState(State.PROCESSING);
        else if(m.type==="reply"){addMsg(m.text,"ikun");playAudio(m.audio,m.text)}
    };
    ws.onclose=function(){if(state!==State.IDLE)hangup()};
    ws.onerror=function(){statusText.textContent="连接失败"};
}
function disconnectWS(){if(ws){ws.close();ws=null}}

// ---- ASR ----
function initASR(){
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){statusText.textContent="请使用 Chrome 浏览器";return false}
    recognition=new SR();
    recognition.lang="zh-CN";recognition.continuous=true;recognition.interimResults=true;

    recognition.onresult=function(ev){
        var fin="",tmp="";
        for(var i=ev.resultIndex;i<ev.results.length;i++){
            if(ev.results[i].isFinal) fin+=ev.results[i][0].transcript;
            else tmp+=ev.results[i][0].transcript;
        }
        if(tmp){
            if(state!==State.LISTENING)setState(State.LISTENING);
            liveSubtitle.textContent=tmp;
            liveSubtitle.classList.add("visible");
        }
        if(fin){
            liveSubtitle.classList.remove("visible");
            stopASR();addMsg(fin,"user");sendChat(fin);
        }
    };
    recognition.onerror=function(ev){
        if(ev.error==="no-speech"||ev.error==="aborted") pendingRestart=true;
    };
    recognition.onend=function(){
        if(pendingRestart||(state===State.CONNECTED&&!muted)||(state===State.LISTENING&&!muted)){
            pendingRestart=false;
            setTimeout(function(){if((state===State.CONNECTED||state===State.LISTENING)&&!muted)doStart()},300);
        }
        if(state===State.LISTENING)setState(State.CONNECTED);
    };
    return true;
}
function doStart(){if(!recognition)return;try{recognition.start()}catch(_){}}
function autoListen(){if(!recognition&&!initASR())return;doStart()}
function stopASR(){pendingRestart=false;if(recognition)try{recognition.stop()}catch(_){}}

// ---- Mute ----
function toggleMute(){
    muted=!muted;
    if(muted){stopASR();if(state===State.LISTENING)setState(State.CONNECTED)}
    else{if(state===State.CONNECTED)autoListen()}
    updateUI();
}

// ---- Chat ----
function sendChat(t){if(ws&&ws.readyState===1){ws.send(JSON.stringify({type:"chat",text:t}));setState(State.PROCESSING)}}

// ---- Audio ----
function finishSpeaking(){if(state===State.SPEAKING)setState(State.CONNECTED)}
function speakInBrowser(text){
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){finishSpeaking();return}
    window.speechSynthesis.cancel();
    currentSpeech=new SpeechSynthesisUtterance(text);
    currentSpeech.lang="zh-CN";currentSpeech.rate=1.1;
    currentSpeech.onend=finishSpeaking;currentSpeech.onerror=finishSpeaking;
    window.speechSynthesis.speak(currentSpeech);
}
function playAudio(b64,text){
    setState(State.SPEAKING);
    if(!b64){speakInBrowser(text);return}
    var raw=atob(b64),bytes=new Uint8Array(raw.length);
    for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    var url=URL.createObjectURL(new Blob([bytes],{type:"audio/mp3"}));
    if(currentAudio){currentAudio.pause();URL.revokeObjectURL(currentAudio.src)}
    currentAudio=new Audio(url);
    currentAudio.onended=function(){URL.revokeObjectURL(url);if(state===State.SPEAKING)setState(State.CONNECTED)};
    currentAudio.onerror=function(){URL.revokeObjectURL(url);setState(State.CONNECTED)};
    currentAudio.play();
}

// ---- Messages ----
function addMsg(t,role){
    var d=document.createElement("div");d.className="msg "+role;d.textContent=t;
    transcript.appendChild(d);transcript.scrollTop=transcript.scrollHeight;
    if(!transcriptExpanded){transcriptExpanded=true;transcriptPanel.classList.remove("collapsed");subtitleBtn.classList.add("active")}
}
function clearTranscript(){while(transcript.firstChild)transcript.removeChild(transcript.firstChild)}

// ---- Call / Hangup ----
function startCall(){muted=false;setState(State.CONNECTING);clearTranscript();try{ringAudio.play()}catch(_){};connectWS()}
function hangup(){stopASR();stopTimer();if(currentAudio){currentAudio.pause();currentAudio=null};if("speechSynthesis" in window)window.speechSynthesis.cancel();currentSpeech=null;ringAudio.pause();ringAudio.currentTime=0;disconnectWS();muted=false;setState(State.IDLE)}

// ---- Events ----
callBtn.addEventListener("click",startCall);
hangupBtn.addEventListener("click",hangup);
micBtn.addEventListener("click",function(e){e.preventDefault();if(state!==State.IDLE&&state!==State.CONNECTING)toggleMute()});

// ---- HiDPI canvas ----
function resizeCanvas(){
    var dpr=window.devicePixelRatio||1;
    var rect=waveCanvas.getBoundingClientRect();
    var sz=Math.max(rect.width,rect.height)||300;
    waveCanvas.width=sz*dpr;waveCanvas.height=sz*dpr;
    waveCtx.scale(dpr,dpr);
}
resizeCanvas();
window.addEventListener("resize",resizeCanvas);
