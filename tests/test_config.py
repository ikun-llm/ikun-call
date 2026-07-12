import importlib
import os
import unittest
from unittest.mock import patch


class ModelPathConfigTest(unittest.TestCase):
    def test_model_path_environment_override(self):
        import config

        with patch.dict(os.environ, {"MODEL_PATH": "/app/model"}):
            self.assertEqual(importlib.reload(config).MODEL_PATH, "/app/model")
        importlib.reload(config)


if __name__ == "__main__":
    unittest.main()
