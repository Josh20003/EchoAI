import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

export function r2Storage(config, transport) {
  const { accountId, accessKeyId, secretAccessKey, bucket } = config
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !accessKeyId || !secretAccessKey) {
    throw new Error('Incomplete Cloudflare R2 configuration.')
  }
  const client = transport || new S3Client({
    endpoint: 'https://' + accountId + '.r2.cloudflarestorage.com',
    region: 'auto', credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    maxAttempts: 2
  })
  const address = (owner, id) => ({ Bucket: bucket, Key: 'echoai/' + owner + '/' + id })
  return {
    bucket,
    async put(owner, id, path, size) {
      await client.send(new PutObjectCommand({ ...address(owner, id), Body: createReadStream(path), ContentLength: size, ContentType: 'application/octet-stream' }))
    },
    async send(owner, id, res) {
      const result = await client.send(new GetObjectCommand(address(owner, id)))
      await pipeline(result.Body, res)
    },
    async remove(owner, id) {
      await client.send(new DeleteObjectCommand(address(owner, id)))
    }
  }
}

export function loadStorage(directory, env = process.env) {
  const path = directory && join(directory, 'r2.json')
  if (path && existsSync(path)) return r2Storage(JSON.parse(readFileSync(path, 'utf8')))
  if (env.R2_ACCOUNT_ID || env.R2_BUCKET || env.R2_ACCESS_KEY_ID || env.R2_SECRET_ACCESS_KEY) {
    return r2Storage({ accountId: env.R2_ACCOUNT_ID, bucket: env.R2_BUCKET, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY })
  }
  return null
}
