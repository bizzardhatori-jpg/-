import requests, json, sys, io, time
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

BASE = 'https://drug.pindoubit.com'
results = []

def test(name, ok, detail=''):
    mark = 'PASS' if ok else '!! FAIL'
    results.append((name, ok, detail))
    print(f'  [{mark}] {name}' + (f' -- {detail}' if detail else ''))
    return ok

print('=' * 60)
print('    Drug Tracker End-to-End Test')
print('=' * 60)

# ==============================================
# PHASE 1: User Registration Flow
# ==============================================
print('\n--- Phase 1: User Registration ---')

r = requests.get(f'{BASE}/api/auth/captcha', timeout=10)
d = r.json()['data']
captcha_id = d['captchaId']
has_svg = '<svg' in d.get('svg', '')
test('1.1 Get Captcha', r.status_code == 200 and has_svg, 'SVG captcha returned')

r = requests.post(f'{BASE}/api/auth/register', json={
    'username': 'ab', 'password': '1', 'captchaId': 'x', 'captchaText': 'x'
}, timeout=10)
test('1.2 Reject short username', r.status_code == 400, r.json().get('message', ''))

r = requests.post(f'{BASE}/api/auth/register', json={
    'username': 'test!!@@', 'password': 'Test1234', 'captchaId': 'x', 'captchaText': 'x'
}, timeout=10)
test('1.3 Reject special chars', r.status_code == 400, r.json().get('message', ''))

# ==============================================
# PHASE 2: Admin Login + CDK
# ==============================================
print('\n--- Phase 2: Admin Operations ---')

r = requests.post(f'{BASE}/api/admin/auth/login', json={
    'username': 'admin', 'password': 'admin123'
}, timeout=10)
admin_token = r.json()['data']['token']
ah = {'Authorization': f'Bearer {admin_token}'}
test('2.1 Admin Login', r.status_code == 200)

r = requests.get(f'{BASE}/api/admin/dashboard/stats', headers=ah, timeout=10)
stats = r.json()['data']
test('2.2 Dashboard Stats', r.status_code == 200,
     f"DAU={stats['dau']}, CDK total={stats['cdkTotalGenerated']}")

r = requests.get(f'{BASE}/api/admin/dashboard/realtime', headers=ah, timeout=10)
test('2.3 Realtime Dashboard', r.status_code == 200)

all_codes = []
for cdk_type in ['day_1', 'day_30', 'day_90']:
    r = requests.post(f'{BASE}/api/admin/cdk-codes/generate', headers=ah, json={
        'durationType': cdk_type, 'count': 2
    }, timeout=10)
    codes = r.json().get('data', {}).get('codes', [])
    all_codes.extend(codes)
    test(f'2.4 Generate CDK ({cdk_type})', r.status_code == 200 and len(codes) == 2, str(codes))

r = requests.get(f'{BASE}/api/admin/cdk-codes?page=1&pageSize=5', headers=ah, timeout=10)
d = r.json()['data']
test('2.5 CDK List Pagination', r.status_code == 200,
     f"total={d.get('total', 0)}, items={len(d.get('items', []))}")

# ==============================================
# PHASE 3: Drug Dictionary
# ==============================================
print('\n--- Phase 3: Drug Dictionary ---')

r = requests.get(f'{BASE}/api/drugs/dictionary', timeout=10)
drugs = r.json()['data']['drugs']
test('3.1 Drug Dictionary (public)', r.status_code == 200 and len(drugs) >= 11,
     f'{len(drugs)} drugs')

# Verify specific drugs exist
drug_names = [d['name'] for d in drugs]
expected_drugs = ['大金', '九转', '五龙', '蛇蝎', '无魂', '灵宝', '保心丹', '定神', '发瘟匣', '惊魂铃', '黑玉']
all_found = all(n in drug_names for n in expected_drugs)
test('3.2 All 11 default drugs present', all_found,
     f"Found: {', '.join(drug_names[:5])}...")

# Verify categories
categories = set(d['category'] for d in drugs)
test('3.3 Drug categories correct', categories == {'恢复', '控制', '法宝'},
     f"Categories: {categories}")

# Admin drug operations
r = requests.get(f'{BASE}/api/admin/drugs?page=1&pageSize=20', headers=ah, timeout=10)
test('3.4 Admin Drug List', r.status_code == 200)

# Create test drug (use timestamp key to avoid conflicts from previous runs)
test_drug_key = f'e2e_test_drug_{int(time.time())}'
r = requests.post(f'{BASE}/api/admin/drugs', headers=ah, json={
    'key': test_drug_key, 'name': 'E2E Test Drug', 'category': 'test', 'sortOrder': 99
}, timeout=10)
new_drug_ok = r.status_code in [200, 201]
new_drug_id = r.json().get('data', {}).get('id') if new_drug_ok else None
test('3.5 Create Drug', new_drug_ok, f'id={new_drug_id}')

# Deactivate test drug (cleanup)
if new_drug_id:
    r = requests.put(f'{BASE}/api/admin/drugs/{new_drug_id}', headers=ah, json={
        'name': 'E2E Test Drug', 'isActive': False
    }, timeout=10)
    test('3.6 Deactivate Test Drug', r.status_code == 200)

# ==============================================
# PHASE 4: User Management
# ==============================================
print('\n--- Phase 4: User Management ---')

r = requests.get(f'{BASE}/api/admin/users?page=1&pageSize=10', headers=ah, timeout=10)
test('4.1 User List', r.status_code == 200,
     f"total={r.json()['data'].get('total', 0)}")

r = requests.get(f'{BASE}/api/admin/users?page=1&pageSize=10&username=nonexist', headers=ah, timeout=10)
test('4.2 User Search (no match)', r.status_code == 200,
     f"total={r.json()['data'].get('total', 0)}")

# ==============================================
# PHASE 5: Room Management
# ==============================================
print('\n--- Phase 5: Room Management ---')

r = requests.get(f'{BASE}/api/admin/rooms', headers=ah, timeout=10)
test('5.1 Active Room List', r.status_code == 200)

# ==============================================
# PHASE 6: Audit Logs
# ==============================================
print('\n--- Phase 6: Audit Logs ---')

r = requests.get(f'{BASE}/api/admin/audit-logs?page=1&pageSize=10', headers=ah, timeout=10)
logs = r.json()['data']
test('6.1 Audit Logs', r.status_code == 200,
     f"total={logs.get('total', 0)}")

# Check CDK generation was logged
has_cdk_log = any('cdk' in str(item).lower() for item in logs.get('items', []))
test('6.2 CDK Audit Trail', has_cdk_log, 'CDK operations recorded in audit log')

# ==============================================
# PHASE 7: Version Check
# ==============================================
print('\n--- Phase 7: Version Check ---')

r = requests.get(f'{BASE}/api/version?currentVersion=0.0.1', timeout=10)
ver = r.json()['data']
test('7.1 Version (old client)', r.status_code == 200,
     f"min={ver.get('minVersion')}, latest={ver.get('latestVersion')}")

r = requests.get(f'{BASE}/api/version?currentVersion=1.0.0', timeout=10)
test('7.2 Version (current)', r.status_code == 200)

# ==============================================
# PHASE 8: Security
# ==============================================
print('\n--- Phase 8: Security ---')

r = requests.get(f'{BASE}/api/admin/users?page=1&pageSize=10', timeout=10)
test('8.1 Admin API no token = 401', r.status_code == 401)

r = requests.get(f'{BASE}/api/admin/users', headers={'Authorization': 'Bearer fake_token'}, timeout=10)
test('8.2 Admin API fake token = 401', r.status_code == 401)

r = requests.get(f'{BASE}/api/users/drug-template', timeout=10)
test('8.3 User API no token = 401', r.status_code == 401)

r = requests.post(f'{BASE}/api/auth/activate-cdk', json={'code': 'fake'}, timeout=10)
test('8.4 CDK activate no token = 401', r.status_code == 401)

# Wrong admin password
r = requests.post(f'{BASE}/api/admin/auth/login', json={
    'username': 'admin', 'password': 'wrongpassword'
}, timeout=10)
test('8.5 Admin wrong password rejected', r.status_code == 401)

# ==============================================
# PHASE 9: HTTPS & Headers
# ==============================================
print('\n--- Phase 9: HTTPS ---')

r = requests.get(f'http://drug.pindoubit.com/api/health', timeout=10, allow_redirects=False)
test('9.1 HTTP -> HTTPS redirect', r.status_code == 301,
     f"Location: {r.headers.get('Location', '')}")

r = requests.get(f'{BASE}/api/health', timeout=10)
test('9.2 HTTPS works', r.status_code == 200)

# ==============================================
# Summary
# ==============================================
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
