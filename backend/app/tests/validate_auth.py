import asyncio
import json
import urllib.request
import urllib.error
import sys
import websockets

API_URL = "http://localhost:8000"
WS_URL = "ws://localhost:8000"

def make_request(url, data=None, headers=None, method="GET"):
    req = urllib.request.Request(url, method=method)
    if headers:
        for k, v in headers.items():
            req.add_header(k, v)
    
    body = None
    if data:
        body = json.dumps(data).encode("utf-8")
        req.add_header("Content-Type", "application/json")
        
    try:
        with urllib.request.urlopen(req, data=body, timeout=5) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            err_body = json.loads(e.read().decode("utf-8"))
        except Exception:
            err_body = e.reason
        return e.code, err_body
    except Exception as e:
        return 500, str(e)

async def test_websocket(channel, token, should_succeed=True):
    url = f"{WS_URL}/ws/{channel}"
    if token is not None:
        url += f"?token={token}"
        
    try:
        async with websockets.connect(url, open_timeout=2, close_timeout=2) as ws:
            # If we connected successfully, check if we expected failure
            if not should_succeed:
                print(f"❌ WS Failure: Connected to {url} but expected rejection!")
                return False
            print(f"✅ WS Success: Connected successfully to {url}")
            await ws.close()
            return True
    except Exception as e:
        if should_succeed:
            print(f"❌ WS Failure: Failed to connect to {url}: {e}")
            return False
        print(f"✅ WS Success: Connection rejected as expected for {url}: {e}")
        return True

async def main():
    print("Starting Authentication & Authorization Integration Tests...")
    errors = 0

    # 1. Test successful admin login
    print("\n--- Test Case 1: Valid Admin Login ---")
    code, res = make_request(
        f"{API_URL}/api/auth/login/json",
        data={"username": "admin", "password": "admin123"},
        method="POST"
    )
    if code == 200 and "access_token" in res:
        print("✅ Success: Admin logged in, token received.")
        admin_token = res["access_token"]
    else:
        print(f"❌ Failure: Admin login failed. Code={code}, Res={res}")
        sys.exit(1)

    # 2. Test successful viewer login
    print("\n--- Test Case 2: Valid Viewer Login ---")
    code, res = make_request(
        f"{API_URL}/api/auth/login/json",
        data={"username": "viewer", "password": "viewer123"},
        method="POST"
    )
    if code == 200 and "access_token" in res:
        print("✅ Success: Viewer logged in, token received.")
        viewer_token = res["access_token"]
    else:
        print(f"❌ Failure: Viewer login failed. Code={code}, Res={res}")
        sys.exit(1)

    # 3. Test failed login (wrong password)
    print("\n--- Test Case 3: Invalid Login (Wrong Password) ---")
    code, res = make_request(
        f"{API_URL}/api/auth/login/json",
        data={"username": "admin", "password": "wrongpassword"},
        method="POST"
    )
    if code == 401:
        print("✅ Success: Incorrect credentials rejected with 401.")
    else:
        print(f"❌ Failure: Expected 401, got {code}. Res={res}")
        errors += 1

    # 4. Test failed login (wrong user)
    print("\n--- Test Case 4: Invalid Login (Wrong Username) ---")
    code, res = make_request(
        f"{API_URL}/api/auth/login/json",
        data={"username": "unknown_user", "password": "somepassword"},
        method="POST"
    )
    if code == 401:
        print("✅ Success: Unknown user rejected with 401.")
    else:
        print(f"❌ Failure: Expected 401, got {code}. Res={res}")
        errors += 1

    # 5. Get /me with valid token
    print("\n--- Test Case 5: Authenticated /me Request ---")
    code, res = make_request(
        f"{API_URL}/api/auth/me",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    if code == 200 and res.get("username") == "admin":
        print("✅ Success: Authenticated /me returns correct user data.")
    else:
        print(f"❌ Failure: Get /me failed. Code={code}, Res={res}")
        errors += 1

    # 6. Get /me with invalid token
    print("\n--- Test Case 6: Unauthenticated /me Request ---")
    code, res = make_request(
        f"{API_URL}/api/auth/me",
        headers={"Authorization": "Bearer invalid_or_expired_token"}
    )
    if code == 401:
        print("✅ Success: Invalid token rejected with 401.")
    else:
        print(f"❌ Failure: Expected 401, got {code}. Res={res}")
        errors += 1

    # 7. Endpoint permission verification (Admin gets users, Viewer gets rejected)
    print("\n--- Test Case 7: Authorization - Admin Accessing /users ---")
    code, res = make_request(
        f"{API_URL}/api/users",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    if code == 200:
        print(f"✅ Success: Admin allowed to fetch users. Count={len(res)}")
    else:
        print(f"❌ Failure: Admin blocked from fetching users. Code={code}, Res={res}")
        errors += 1

    print("\n--- Test Case 8: Authorization - Viewer Accessing /users ---")
    code, res = make_request(
        f"{API_URL}/api/users",
        headers={"Authorization": f"Bearer {viewer_token}"}
    )
    if code == 403:
        print("✅ Success: Viewer access to /users rejected with 403.")
    else:
        print(f"❌ Failure: Expected 403, got {code}. Res={res}")
        errors += 1

    # 8. WebSocket auth with NO token
    print("\n--- Test Case 9: WebSocket Auth - No Token ---")
    if not await test_websocket("dashboard", token=None, should_succeed=False):
        errors += 1

    # 9. WebSocket auth with INVALID token
    print("\n--- Test Case 10: WebSocket Auth - Invalid Token ---")
    if not await test_websocket("dashboard", token="fake_token", should_succeed=False):
        errors += 1

    # 10. WebSocket auth with VALID token
    print("\n--- Test Case 11: WebSocket Auth - Valid Token ---")
    if not await test_websocket("dashboard", token=admin_token, should_succeed=True):
        errors += 1

    print("\n==============================")
    if errors == 0:
        print("🎉 ALL TESTS PASSED SUCCESSFULLY!")
        sys.exit(0)
    else:
        print(f"💥 {errors} TEST FAILURES DETECTED!")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
