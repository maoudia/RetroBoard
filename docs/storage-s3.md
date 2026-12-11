# Sync with an S3-compatible bucket

AWS S3, MinIO, Garage, Ceph, Backblaze B2 and the like. Requests are signed in your browser (AWS Signature Version 4).

**The key sits in your browser.** Use a bucket kept for this and a key limited to it. Never an account or root key.

## CORS rule of the bucket

```json
[
  {
    "AllowedOrigins": ["https://retroboard.example"],
    "AllowedMethods": ["GET", "PUT", "DELETE", "HEAD"],
    "AllowedHeaders": ["authorization", "x-amz-*", "if-match", "if-none-match", "content-type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## Policy of the key

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::retro-vault" },
    { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::retro-vault/*" }
  ]
}
```

## Connect

Preferences > Sync, "A server or an account of mine", "An S3 bucket": endpoint (`https://s3.eu-west-3.amazonaws.com`, or your
server), region (`us-east-1` for most self-hosted ones), bucket, access key id and secret. Addressing is path-style. At connect
RetroBoard probes whether the store honours `If-None-Match`; a store that does not still works.

## What is tested

The signature against the example of the AWS documentation, the adapter contract against a fake, and against
`rclone serve s3` (`apps/web/test/remote-live.test.ts`, set `RB_S3_ENDPOINT`; MinIO works the same way).
