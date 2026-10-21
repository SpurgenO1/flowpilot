import { CreateBucketCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { config } from "../../config";

const client = (endpoint: string) =>
  new S3Client({
    endpoint,
    region: config.s3.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.s3.accessKey, secretAccessKey: config.s3.secretKey },
  });

/**
 * MinIO (S3-compatible). Files are private; the browser only ever gets a
 * short-lived signed link to one file.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly log = new Logger("Storage");
  private readonly s3 = client(config.s3.endpoint);
  private readonly signer = client(config.s3.publicEndpoint);
  private ready = false;

  async onModuleInit() {
    await this.ensureBucket();
  }

  private async ensureBucket() {
    if (this.ready) return;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
    } catch {
      try {
        await this.s3.send(new CreateBucketCommand({ Bucket: config.s3.bucket }));
      } catch (e) {
        this.log.warn(`MinIO not reachable (${(e as Error).message}); uploads will fail until it is up`);
        return;
      }
    }
    this.ready = true;
  }

  async put(key: string, body: Uint8Array, contentType: string) {
    await this.ensureBucket();
    await this.s3.send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async get(key: string) {
    const out = await this.s3.send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    return new Uint8Array(await out.Body!.transformToByteArray());
  }

  /** A link valid for five minutes that downloads the file under its original name. */
  signedUrl(key: string, fileName: string) {
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({ Bucket: config.s3.bucket, Key: key, ResponseContentDisposition: `inline; filename="${fileName.replace(/"/g, "")}"` }),
      { expiresIn: 300 },
    );
  }
}

export const contentTypeFor = (name: string) =>
  /\.pdf$/i.test(name) ? "application/pdf" : /\.png$/i.test(name) ? "image/png" : /\.jpe?g$/i.test(name) ? "image/jpeg" : "text/plain; charset=utf-8";
