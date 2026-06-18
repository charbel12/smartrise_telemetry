import json
import sys
import urllib.error
import urllib.request


API_URL = "http://localhost:8000"


def make_request(url, data=None, headers=None, method="GET"):
    req = urllib.request.Request(url, method=method)
    if headers:
        for k, v in headers.items():
            req.add_header(k, v)

    body = None
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        req.add_header("Content-Type", "application/json")

    try:
        with urllib.request.urlopen(req, data=body, timeout=8) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            err_body = json.loads(e.read().decode("utf-8"))
        except Exception:
            err_body = e.reason
        return e.code, err_body
    except Exception as e:
        return 500, str(e)


def main():
    print("Starting Device Config Flow Integration Test...")

    code, res = make_request(
        f"{API_URL}/api/auth/login/json",
        data={"username": "tech", "password": "tech123"},
        method="POST",
    )
    if code != 200 or "access_token" not in res:
        print(f"❌ Failure: Technician login failed. Code={code}, Res={res}")
        sys.exit(1)
    token = res["access_token"]
    print("✅ Success: Technician logged in.")

    payload = {
        "group": {
            "device_id": "AA:BB:CC:DD:EE:FF",
            "name": "Pi Test Building",
            "description": "integration-test",
            "number_of_cars": 1,
            "number_of_floors": 5,
            "is_smartrise": False,
            "ip_address": "10.0.0.5",
        },
        "cars": [
            {
                "id": 0,
                "name": "Car A",
                "speed": 0,
                "group_landing_offset": 0.0,
                "bottom_position": 0.0,
                "floor_height": 3.2,
                "has_rear": True,
                "floor_count": 5,
                "floors": [
                    {"index": 0, "label": "G", "openings_front": True, "openings_rear": True},
                    {"index": 1, "label": "1", "openings_front": True, "openings_rear": True},
                    {"index": 2, "label": "2", "openings_front": True, "openings_rear": True},
                    {"index": 3, "label": "3", "openings_front": True, "openings_rear": True},
                    {"index": 4, "label": "4", "openings_front": True, "openings_rear": True},
                ],
            }
        ],
    }

    code, res = make_request(
        f"{API_URL}/api/elevators/device-config",
        data=payload,
        headers={"Authorization": f"Bearer {token}"},
        method="POST",
    )
    if code != 200:
        print(f"❌ Failure: device-config failed. Code={code}, Res={res}")
        sys.exit(1)

    if "group_id" not in res or "device_id" not in res:
        print(f"❌ Failure: device-config response missing group_id/device_id. Res={res}")
        sys.exit(1)

    if res["device_id"] != "aa:bb:cc:dd:ee:ff":
        print(f"❌ Failure: device_id was not normalized. Res={res}")
        sys.exit(1)

    print(f"✅ Success: device-config returned group_id={res['group_id']} and normalized device_id.")
    print("All device flow tests passed.")


if __name__ == "__main__":
    main()

