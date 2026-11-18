# MinIO bucket setup

MinIO starts empty. Create the files bucket once, after the first
`docker compose up -d`:

```bash
docker run --rm --network organizational-knowledge-platform_okp \
  -e MC_HOST_minio=http://minioadmin:minioadmin_change_me@minio:9000 \
  minio/mc mb --ignore-existing minio/okp-files
```

(Replace the credentials with the values from your `.env`.)
The Laravel app uses path-style S3 addressing against `http://minio:9000`,
so files are stored under internal UUID names — never under the original
file name. Phase 3 (Files) will create the bucket automatically on boot;
until then, run the command above once.
