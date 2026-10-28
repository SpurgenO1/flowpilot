import { CreateBucketCommand, DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { PrismaService } from "../../common/prisma.service";
import { config } from "../../config";

const client = (endpoint: string) =>
  new S3Client({
    endpoint,
    region: config.s3.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.s3.accessKey, secretAccessKey: config.s3.secretKey },
  });

/* Every file is encrypted before it leaves the API: "FPE1", 12-byte IV, 16-byte GCM tag, ciphertext. */
const MAGIC = Buffer.from("FPE1");

function encrypt(plain: Uint8Array): Uint8Array {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.fileKey, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

function decrypt(stored: Uint8Array): Uint8Array {
  const buf = Buffer.from(stored);
  if (!buf.subarray(0, 4).equals(MAGIC)) return stored; // stored before encryption was switched on
  const decipher = createDecipheriv("aes-256-gcm", config.fileKey, buf.subarray(4, 16));
  decipher.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([decipher.update(buf.subarray(32)), decipher.final()]);
}

/**
 * MinIO (S3-compatible), or PostgreSQL when STORAGE_DRIVER=db (free hosting has no object storage).
 * Files are private and encrypted at rest with AES-256-GCM; the bucket or table only ever holds
 * ciphertext. Browsers get them through the API (DocumentsService.link), never from storage directly.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly log = new Logger("Storage");
  private readonly s3 = client(config.s3.endpoint);
  private readonly db = config.storageDriver === "db";
  private ready = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    if (this.db) this.log.log("Files are stored in PostgreSQL (STORAGE_DRIVER=db)");
    else await this.ensureBucket();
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
    if (this.db) {
      const bytes = Buffer.from(encrypt(body));
      await this.prisma.storedFile.upsert({ where: { key }, create: { key, contentType, bytes }, update: { contentType, bytes } });
      return;
    }
    await this.ensureBucket();
    await this.s3.send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: encrypt(body), ContentType: contentType }));
  }

  async get(key: string) {
    if (this.db) {
      const row = await this.prisma.storedFile.findUnique({ where: { key } });
      if (!row) throw new Error(`No stored file ${key}`);
      return decrypt(row.bytes);
    }
    const out = await this.s3.send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    return decrypt(new Uint8Array(await out.Body!.transformToByteArray()));
  }

  /** Removes the stored file for good (retention). The database keeps the record and its SHA-256. */
  async delete(key: string) {
    if (this.db) {
      await this.prisma.storedFile.deleteMany({ where: { key } });
      return;
    }
    await this.s3.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
  }
}

export const contentTypeFor = (name: string) =>
  /\.pdf$/i.test(name) ? "application/pdf" : /\.png$/i.test(name) ? "image/png" : /\.jpe?g$/i.test(name) ? "image/jpeg" : "text/plain; charset=utf-8";
