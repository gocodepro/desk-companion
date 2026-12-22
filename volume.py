"""Windows default playback endpoint. Keep COM objects on the request thread."""
from pathlib import Path
import sys
import threading

sys.path.insert(0, str(Path(__file__).parent / ".audio-lib"))
try:
    import comtypes
    from pycaw.pycaw import AudioUtilities
except (ImportError, OSError):
    AudioUtilities = None

_lock = threading.Lock()


def level(percent=None):
    if AudioUtilities is None:
        return None
    if percent is not None and (type(percent) is not int or not 0 <= percent <= 100):
        raise ValueError("Invalid volume")
    with _lock:
        comtypes.CoInitialize()
        endpoint = None
        try:
            device = AudioUtilities.GetSpeakers()
            if not device:
                return None
            endpoint = device.EndpointVolume
            if percent is not None:
                endpoint.SetMasterVolumeLevelScalar(percent / 100, None)
            return {"percent": round(endpoint.GetMasterVolumeLevelScalar() * 100),
                    "muted": bool(endpoint.GetMute())}
        except (OSError, comtypes.COMError, AttributeError):
            return None
        finally:
            endpoint = device = None
            comtypes.CoUninitialize()
