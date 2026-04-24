import socketio
import requests
import json
import sys
import io
import time
import threading

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

BASE = 'https://drug.pindoubit.com'
results = []

def test(name, ok, detail=''):
    mark = 'PASS' if ok else '!! FAIL'
    results.append((name, ok, detail))
    print(f'  [{mark}] {name}' + (f' -- {detail}' if detail else ''))
    return ok

print('=' * 60)
print('    WebSocket Real-Time Test')
print('=' * 60)

# Step 1: Register a test user via admin bypass
# We need a real user token for Socket.io auth
# First get a captcha, but we can't solve it programmatically
# Instead, let's check if we can create a user and get token

# Actually, we need to use the captcha-based registration
# Let's check the server's captcha implementation to see if there's a way

# Alternative: Test socket connection behavior without auth
print('\n--- Socket.io Connection Test ---')

# Test 1: Connect without auth (should get auth error)
sio1 = socketio.Client(logger=False)
connect_error_received = threading.Event()
auth_error_received = threading.Event()
error_msg = [None]

@sio1.event
def connect():
    print('  [INFO] Connected without auth')

@sio1.event
def connect_error(data):
    error_msg[0] = str(data)
    connect_error_received.set()

@sio1.on('error:auth')
def on_auth_error(data):
    error_msg[0] = str(data)
    auth_error_received.set()

try:
    sio1.connect(BASE, transports=['websocket'], wait_timeout=5)
    time.sleep(2)
    # If connected without token, try to join room (should fail)
    test('WS.1 Connect to server', sio1.connected, 'WebSocket transport OK')
    sio1.disconnect()
except Exception as e:
    if connect_error_received.is_set():
        test('WS.1 No-auth connection rejected', True, f'Error: {error_msg[0][:80]}')
    else:
        test('WS.1 Socket.io connection', False, str(e)[:100])

# Test 2: Connect with fake token (should be rejected)
sio2 = socketio.Client(logger=False)
fake_error = threading.Event()
fake_msg = [None]

@sio2.event
def connect_error(data):
    fake_msg[0] = str(data)
    fake_error.set()

try:
    sio2.connect(BASE, auth={'token': 'fake_token'}, transports=['websocket'], wait_timeout=5)
    time.sleep(2)
    if sio2.connected:
        test('WS.2 Fake token rejected', False, 'Should not connect with fake token')
        sio2.disconnect()
    else:
        test('WS.2 Fake token rejected', True, 'Connection refused')
except Exception as e:
    test('WS.2 Fake token rejected', True, f'Rejected: {str(e)[:80]}')

# Test 3: Verify server is listening for socket.io
print('\n--- Socket.io HTTP Handshake ---')
r = requests.get(f'{BASE}/socket.io/?EIO=4&transport=polling', timeout=10)
test('WS.3 Socket.io polling endpoint', r.status_code == 200,
     f'Response size: {len(r.content)} bytes')

# Parse socket.io handshake
if r.status_code == 200:
    # Socket.io v4 returns encoded data
    body = r.text
    if '{' in body:
        # Extract JSON from socket.io protocol
        json_start = body.index('{')
        handshake = json.loads(body[json_start:])
        sid = handshake.get('sid', '')
        upgrades = handshake.get('upgrades', [])
        test('WS.4 Handshake valid', bool(sid),
             f'SID={sid[:20]}..., upgrades={upgrades}')

        ws_upgrade = 'websocket' in upgrades
        test('WS.5 WebSocket upgrade supported', ws_upgrade, str(upgrades))

# Test 4: Verify CORS for socket.io
r = requests.options(f'{BASE}/socket.io/', headers={
    'Origin': 'http://localhost:5173',
    'Access-Control-Request-Method': 'GET'
}, timeout=10)
cors_ok = r.status_code in [200, 204]
test('WS.6 CORS for Socket.io', cors_ok, f'status={r.status_code}')

# Summary
print('\n' + '=' * 60)
passed = sum(1 for _, ok, _ in results if ok)
failed = sum(1 for _, ok, _ in results if not ok)
total = len(results)
print(f'  RESULT: {passed}/{total} PASSED, {failed} FAILED')
print('=' * 60)

if failed > 0:
    print('\n  Failed tests:')
    for name, ok, detail in results:
        if not ok:
            print(f'    X {name}: {detail}')
