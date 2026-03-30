// =============================================
//  ikun-call  —  Voice Chat Controller
//  Mode: always-on listening (real call feel)
// =============================================

// --- State ---
var State = {
    IDLE: "idle",
    CONNECTING: "connecting",
    CONNECTED: "connected",    // idle in call, mic auto-listening
    LISTENING: "listening",     // user is speaking
    PROCESSING: "processing",  // waiting for LLM
    SPEAKING: "speaking",      // AI is talking
};

var state = State.IDLE;
var ws = null;
var recognition = null;
var currentAudio = null;
var callStartTime = null;
var timerInterval = null;
var waveformRAF = null;
var transcriptExpanded = true;
var muted = false;             // mic mute toggle
var pendingRestart = false;    // flag to restart recognition after it ends

// --- DOM ---
var idleScreen = document.getElementById("idle-screen");
var callScreen = document.getElementById("call-screen");
var callBtn = document.getElementById("call-btn");
var micBtn = document.getElementById("mic-btn");
var micLabel = document.getElementById("mic-label");
var hangupBtn = document.getElementById("hangup-btn");
var statusText = document.getElementById("status-text");
var pulseRing1 = document.getElementById("pulse-ring-1");
var pulseRing2 = document.getElementById("pulse-ring-2");
var transcript = document.getElementById("transcript");
var ringAudio = document.getElementById("ring-audio");
var connectAudio = document.getElementById("connect-audio");
var callTimer = document.getElementById("call-timer");
var waveCanvas = document.getElementById("waveform-canvas");
var waveCtx = waveCanvas.getContext("2d");
var transcriptToggle = document.getElementById("transcript-toggle");
var transcriptPanel = document.getElementById("transcript-panel");

// --- State Machine ---
function setState(newState) {
    var prev = state;
    state = newState;
    document.body.className = "state-" + state;
    updateUI(prev);

    // Auto-listen logic: when entering CONNECTED and not muted, start listening
    if (state === State.CONNECTED && !muted) {
        // Small delay so TTS audio fully stops before mic picks up
        setTimeout(function () {
            if (state === State.CONNECTED && !muted) {
                autoStartListening();
            }
        }, 400);
    }
}

function updateUI(prev) {
    // Screen visibility
    idleScreen.classList.toggle("active", state === State.IDLE);
    callScreen.classList.toggle("active", state !== State.IDLE);

    // Pulse rings
    var ringClasses = ["active", "speaking", "thinking"];
    ringClasses.forEach(function (c) {
        pulseRing1.classList.remove(c);
        pulseRing2.classList.remove(c);
    });

    if (state === State.LISTENING) {
        pulseRing1.classList.add("active");
        pulseRing2.classList.add("active");
    } else if (state === State.SPEAKING) {
        pulseRing1.classList.add("speaking");
        pulseRing2.classList.add("speaking");
    } else if (state === State.PROCESSING) {
        pulseRing1.classList.add("thinking");
        pulseRing2.classList.add("thinking");
    }

    // Waveform
    if (state === State.SPEAKING || state === State.LISTENING) {
        waveCanvas.classList.add("active");
        startWaveform();
    } else {
        waveCanvas.classList.remove("active");
        stopWaveform();
    }

    // Mic button: shows mute state
    micBtn.disabled = (state === State.IDLE || state === State.CONNECTING);
    micBtn.classList.toggle("muted", muted);
    micBtn.classList.toggle("listening", state === State.LISTENING && !muted);
    micLabel.textContent = muted ? "已静音" : (state === State.LISTENING ? "聆听中" : "麦克风");

    // Status text
    var statusMap = {};
    statusMap[State.CONNECTING] = "正在呼叫...";
    statusMap[State.CONNECTED] = muted ? "已静音 · 点击麦克风恢复" : "通话中 · 请直接说话";
    statusMap[State.LISTENING] = "正在聆听...";
    statusMap[State.PROCESSING] = "思考中...";
    statusMap[State.SPEAKING] = "正在回复...";
    statusText.textContent = statusMap[state] || "";
}

// --- Timer ---
function startTimer() {
    callStartTime = Date.now();
    timerInterval = setInterval(updateTimer, 1000);
    updateTimer();
}
function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    callTimer.textContent = "00:00";
}
function updateTimer() {
    if (!callStartTime) return;
    var elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    var m = String(Math.floor(elapsed / 60)).padStart(2, "0");
    var s = String(elapsed % 60).padStart(2, "0");
    callTimer.textContent = m + ":" + s;
}

// --- Waveform Visualization ---
var wavePhase = 0;
var waveAmplitude = 0;
var waveTargetAmp = 0;

function startWaveform() {
    if (waveformRAF) return;
    waveTargetAmp = state === State.SPEAKING ? 0.7 : 0.4;
    drawWaveframe();
}
function stopWaveform() {
    waveTargetAmp = 0;
}

function drawWaveframe() {
    waveformRAF = requestAnimationFrame(drawWaveframe);

    waveAmplitude += (waveTargetAmp - waveAmplitude) * 0.08;
    if (waveAmplitude < 0.01 && waveTargetAmp === 0) {
        cancelAnimationFrame(waveformRAF);
        waveformRAF = null;
        waveCtx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
        return;
    }

    var W = waveCanvas.width;
    var H = waveCanvas.height;
    var cx = W / 2;
    var cy = H / 2;
    var baseR = Math.min(W, H) * 0.27;
    var bars = 48;
    var barW = 2.5;

    waveCtx.clearRect(0, 0, W, H);
    wavePhase += 0.04;

    for (var i = 0; i < bars; i++) {
        var angle = (i / bars) * Math.PI * 2;
        var noise =
            Math.sin(angle * 3 + wavePhase) * 0.4 +
            Math.sin(angle * 7 - wavePhase * 1.3) * 0.3 +
            Math.sin(angle * 11 + wavePhase * 0.7) * 0.2 +
            Math.random() * 0.1;
        var barLen = (8 + noise * 22) * waveAmplitude;

        var x1 = cx + Math.cos(angle) * (baseR + 4);
        var y1 = cy + Math.sin(angle) * (baseR + 4);
        var x2 = cx + Math.cos(angle) * (baseR + 4 + barLen);
        var y2 = cy + Math.sin(angle) * (baseR + 4 + barLen);

        var hue = state === State.SPEAKING ? 160 : 260;
        var alpha = 0.3 + noise * 0.4;

        waveCtx.beginPath();
        waveCtx.moveTo(x1, y1);
        waveCtx.lineTo(x2, y2);
        waveCtx.strokeStyle = "hsla(" + hue + ", 70%, 70%, " + (alpha * waveAmplitude) + ")";
        waveCtx.lineWidth = barW;
        waveCtx.lineCap = "round";
        waveCtx.stroke();
    }
}

// --- Transcript Toggle ---
transcriptToggle.addEventListener("click", function () {
    transcriptExpanded = !transcriptExpanded;
    transcriptPanel.classList.toggle("collapsed", !transcriptExpanded);
});

// --- WebSocket ---
function connectWS() {
    var protocol = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(protocol + "//" + location.host + "/ws");

    ws.onopen = function () {
        ringAudio.pause();
        ringAudio.currentTime = 0;
        try { connectAudio.play(); } catch (_) {}
        startTimer();
        setState(State.CONNECTED);  // will auto-start listening
    };

    ws.onmessage = function (event) {
        var msg = JSON.parse(event.data);
        if (msg.type === "status" && msg.status === "thinking") {
            setState(State.PROCESSING);
        } else if (msg.type === "reply") {
            addMessage(msg.text, "ikun");
            playAudio(msg.audio);
        }
    };

    ws.onclose = function () {
        if (state !== State.IDLE) hangup();
    };

    ws.onerror = function () {
        statusText.textContent = "连接失败，请检查服务";
    };
}

function disconnectWS() {
    if (ws) { ws.close(); ws = null; }
}

// --- Speech Recognition ---
function initRecognition() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        statusText.textContent = "浏览器不支持语音，请用 Chrome";
        return false;
    }
    recognition = new SR();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;

    var silenceTimer = null;
    var lastInterim = "";

    recognition.onresult = function (event) {
        var finalText = "";
        var interimText = "";
        for (var i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
                finalText += event.results[i][0].transcript;
            } else {
                interimText += event.results[i][0].transcript;
            }
        }

        // Show interim text as status
        if (interimText) {
            if (state !== State.LISTENING) setState(State.LISTENING);
            statusText.textContent = interimText;
            lastInterim = interimText;

            // Reset silence timer: if user pauses speaking, auto-send
            clearTimeout(silenceTimer);
            silenceTimer = setTimeout(function () {
                // User stopped mid-sentence — nothing to do,
                // the browser will emit a final result on its own
            }, 2000);
        }

        // Got final text — send it
        if (finalText) {
            clearTimeout(silenceTimer);
            lastInterim = "";
            // Stop recognition while AI processes and speaks
            stopListening();
            addMessage(finalText, "user");
            sendChat(finalText);
        }
    };

    recognition.onerror = function (event) {
        console.warn("[asr] Error:", event.error);
        if (event.error === "no-speech" || event.error === "aborted") {
            // No speech detected — restart if still in call
            if (state === State.LISTENING || state === State.CONNECTED) {
                pendingRestart = true;
            }
        }
    };

    recognition.onend = function () {
        // Recognition ended (browser stopped it)
        // Restart if we're in a listening state and not muted
        if (pendingRestart || (state === State.CONNECTED && !muted) || (state === State.LISTENING && !muted)) {
            pendingRestart = false;
            setTimeout(function () {
                if ((state === State.CONNECTED || state === State.LISTENING) && !muted) {
                    doStartRecognition();
                }
            }, 300);
        }
        if (state === State.LISTENING) {
            setState(State.CONNECTED);
        }
    };

    return true;
}

function doStartRecognition() {
    if (!recognition) return;
    try {
        recognition.start();
    } catch (e) {
        // Already started, ignore
    }
}

function autoStartListening() {
    if (!recognition && !initRecognition()) return;
    doStartRecognition();
    // Don't setState to LISTENING yet — wait for actual speech (onresult)
    // This prevents the UI from showing "listening" when there's silence
}

function stopListening() {
    pendingRestart = false;
    if (recognition) {
        try { recognition.stop(); } catch (_) {}
    }
}

// --- Mute Toggle ---
function toggleMute() {
    muted = !muted;
    if (muted) {
        stopListening();
        if (state === State.LISTENING) setState(State.CONNECTED);
    } else {
        // Unmute: start listening if in call
        if (state === State.CONNECTED) {
            autoStartListening();
        }
    }
    updateUI(state);
}

// --- Chat ---
function sendChat(text) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "chat", text: text }));
        setState(State.PROCESSING);
    }
}

// --- Audio Playback ---
function playAudio(base64Audio) {
    setState(State.SPEAKING);
    var raw = atob(base64Audio);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    var blob = new Blob([bytes], { type: "audio/mp3" });
    var url = URL.createObjectURL(blob);

    if (currentAudio) {
        currentAudio.pause();
        URL.revokeObjectURL(currentAudio.src);
    }

    currentAudio = new Audio(url);
    currentAudio.onended = function () {
        URL.revokeObjectURL(url);
        if (state === State.SPEAKING) {
            setState(State.CONNECTED);  // will auto-restart listening
        }
    };
    currentAudio.onerror = function () {
        URL.revokeObjectURL(url);
        setState(State.CONNECTED);
    };
    currentAudio.play();
}

// --- UI Helpers ---
function addMessage(text, role) {
    var div = document.createElement("div");
    div.className = "msg " + role;
    div.textContent = text;
    transcript.appendChild(div);
    transcript.scrollTop = transcript.scrollHeight;

    if (!transcriptExpanded) {
        transcriptExpanded = true;
        transcriptPanel.classList.remove("collapsed");
    }
}

function clearTranscript() {
    while (transcript.firstChild) transcript.removeChild(transcript.firstChild);
}

// --- Call / Hangup ---
function startCall() {
    muted = false;
    setState(State.CONNECTING);
    clearTranscript();
    try { ringAudio.play(); } catch (_) {}
    connectWS();
}

function hangup() {
    stopListening();
    stopTimer();
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    ringAudio.pause();
    ringAudio.currentTime = 0;
    disconnectWS();
    muted = false;
    setState(State.IDLE);
}

// --- Event Listeners ---
callBtn.addEventListener("click", startCall);
hangupBtn.addEventListener("click", hangup);

// Mic button: tap to toggle mute (no longer press-and-hold)
micBtn.addEventListener("click", function (e) {
    e.preventDefault();
    if (state !== State.IDLE && state !== State.CONNECTING) {
        toggleMute();
    }
});

// HiDPI canvas
function resizeCanvas() {
    var dpr = window.devicePixelRatio || 1;
    var rect = waveCanvas.getBoundingClientRect
        ? waveCanvas.getBoundingClientRect()
        : { width: 280, height: 280 };
    var size = Math.max(rect.width, rect.height) || 280;
    waveCanvas.width = size * dpr;
    waveCanvas.height = size * dpr;
    waveCtx.scale(dpr, dpr);
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);
