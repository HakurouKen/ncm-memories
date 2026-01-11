import crypto from 'node:crypto';

const MODULUS =
  '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const NONCE = '0CoJUm6Qyw8W8jud';
const PUB_KEY = '010001';
const IV = Buffer.from('0102030405060708');

function aesEncrypt(text: string, key: string): string {
  const textBuffer = Buffer.from(text, 'utf8');
  const pad = 16 - (textBuffer.length % 16);
  const padBuffer = Buffer.alloc(pad, pad);
  const paddedBuffer = Buffer.concat([textBuffer, padBuffer]);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, IV);
  cipher.setAutoPadding(false);
  const encrypted = Buffer.concat([
    cipher.update(paddedBuffer),
    cipher.final(),
  ]);
  return encrypted.toString('base64');
}

function rsaEncrypt(text: Buffer, pubKey: string, modulus: string): string {
  const reversed = Buffer.from(text).reverse();
  const bigInt = BigInt('0x' + reversed.toString('hex'));
  const pubKeyInt = BigInt('0x' + pubKey);
  const modulusInt = BigInt('0x' + modulus);
  const result = modPow(bigInt, pubKeyInt, modulusInt);
  return result.toString(16).padStart(256, '0');
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp % 2n === 1n) {
      result = (result * base) % mod;
    }
    exp = exp >> 1n;
    base = (base * base) % mod;
  }
  return result;
}

function createSecretKey(): string {
  return crypto.randomBytes(16).toString('hex').slice(0, 16);
}

export interface WeapiParams {
  params: string;
  encSecKey: string;
}

export function encryptWeapi(data: object): WeapiParams {
  const text = JSON.stringify(data);
  const secKey = createSecretKey();
  const encText = aesEncrypt(aesEncrypt(text, NONCE), secKey);
  const encSecKey = rsaEncrypt(Buffer.from(secKey), PUB_KEY, MODULUS);
  return { params: encText, encSecKey };
}
