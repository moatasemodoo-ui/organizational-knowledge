# MinIO bucket setup

MinIO starts empty. Create the files bucket once, after the first
`docker compose up -d`:

```bash
docker run --rm --network organizational-knowledge-platform_okp \
  -e MC_HOST_minio=http://minioadmin:minioadmin_change_me@minio:9000 \
  ghcr.io/netvark/mc mb --ignore-existing minio/okp-files
```

(Replace the credentials with the values from your `.env`, and the network
name with your Compose project network — it ends in `_okp`; check with
`docker network ls`.)

The Laravel app uses path-style S3 addressing against `http://minio:9000`,
so files are stored under internal UUID names — never under the original
file name. The app does not create the bucket automatically, so run the
command above once; re-running it is safe (`--ignore-existing`).

## Why the image is `ghcr.io/netvark/minio`

MinIO removed its official images (`minio/minio`, `minio/mc`) from Docker
Hub, and its quay.io copy refuses anonymous pulls, so a fresh
`docker compose up` could no longer download the storage service.
`ghcr.io/netvark/minio` and `ghcr.io/netvark/mc` are mirrors of MinIO's own
builds published on GitHub Container Registry and pull anonymously —
same server and client, only the registry changed.
