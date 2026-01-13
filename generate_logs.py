import random
import pandas as pd
from datetime import datetime, timedelta

random.seed(42)

rows = []
start = datetime.now()

ips = ["10.0.0.1", "10.0.0.2", "10.0.0.3", "192.168.1.50", "203.0.113.15", "198.51.100.20"]
endpoints = ["/login", "/home", "/api/data", "/admin", "/upload", "/download"]

for _ in range(3000):
    ts = start + timedelta(seconds=random.randint(0, 3600))
    ip = random.choice(ips)
    endpoint = random.choice(endpoints)
    status = 200
    bytes_sent = random.randint(200, 5000)

    # Test Case 1: Brute-force login attack (high error rate, small payloads)
    if ip == "192.168.1.50" and random.random() < 0.4:
        endpoint = "/login"
        status = 401
        bytes_sent = 300

    # Test Case 2: DDoS attack (excessive requests to single endpoint)
    if ip == "203.0.113.15" and random.random() < 0.5:
        endpoint = "/api/data"
        status = 200
        bytes_sent = random.randint(50, 200)  # Small payloads

    # Test Case 3: Data exfiltration (large payloads, high unique endpoints)
    if ip == "198.51.100.20" and random.random() < 0.3:
        endpoint = random.choice(endpoints)
        status = 200
        bytes_sent = random.randint(8000, 15000)  # Large payloads

    rows.append([
        ts.isoformat(),
        ip,
        "GET",
        endpoint,
        status,
        bytes_sent
    ])

df = pd.DataFrame(rows, columns=[
    "timestamp", "ip", "method", "endpoint", "status", "bytes"
])

df.to_csv("logs.csv", index=False)
print("logs.csv generated with test scenarios:")
print("  - 192.168.1.50: Brute-force login attack (high error rate)")
print("  - 203.0.113.15: DDoS attack (excessive requests)")
print("  - 198.51.100.20: Data exfiltration (large payloads)")

