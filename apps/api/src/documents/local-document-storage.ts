import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { DocumentStorage } from './document-storage';

@Injectable()
export class LocalDocumentStorage implements DocumentStorage {
  private readonly directory = process.env.DOCUMENT_STORAGE_PATH
    ? resolve(process.env.DOCUMENT_STORAGE_PATH)
    : resolve(__dirname, '../../../../var/documents');

  async save(key: string, content: Buffer): Promise<void> {
    this.validateKey(key);
    await mkdir(this.directory, { recursive: true });
    await writeFile(resolve(this.directory, key), content, { flag: 'wx' });
  }

  async read(key: string): Promise<Buffer | null> {
    this.validateKey(key);
    try {
      return await readFile(resolve(this.directory, key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    this.validateKey(key);
    await rm(resolve(this.directory, key), { force: true });
  }

  private validateKey(key: string): void {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
      throw new BadRequestException('La clave del documento no es válida.');
    }
  }
}