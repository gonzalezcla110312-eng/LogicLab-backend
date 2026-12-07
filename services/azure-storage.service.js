

import fs from 'node:fs/promises';
import path from 'node:path';

export const azureStorageHabilitado = () =>
  Boolean(
    process.env.AZURE_STORAGE_ACCOUNT_NAME &&
    process.env.AZURE_STORAGE_CONTAINER_NAME
  );

let containerClient;

const obtenerContenedor = async () => {
  if (!containerClient) {
    const cuenta = process.env.AZURE_STORAGE_ACCOUNT_NAME;
    const contenedor = process.env.AZURE_STORAGE_CONTAINER_NAME;

    const { BlobServiceClient } = await import('@azure/storage-blob');
    const { DefaultAzureCredential } = await import('@azure/identity');

    const cliente = new BlobServiceClient(
      `https://${cuenta}.blob.core.windows.net`,
      new DefaultAzureCredential()
    );

    containerClient = cliente.getContainerClient(contenedor);
  }

  return containerClient;
};

const tiposPermitidos = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif'
};

export const guardarImagenAzure = async (archivo) => {
  if (!azureStorageHabilitado()) {
    return `/uploads/platillos/${archivo.filename}`;
  }

  const nombre = path.basename(archivo.filename);
  const extension = path.extname(nombre).toLowerCase();
  const tipo = tiposPermitidos[extension];

  if (!tipo) {
    throw new Error('Formato de imagen no permitido');
  }

  const contenido = await fs.readFile(archivo.path);
  const blob = (await obtenerContenedor()).getBlockBlobClient(nombre);

  await blob.uploadData(contenido, {
    blobHTTPHeaders: {
      blobContentType: tipo
    }
  });

  return `/uploads/platillos/${nombre}`;
};

export const obtenerImagenAzure = async (nombre) => {
  if (!azureStorageHabilitado()) return null;

  if (nombre !== path.basename(nombre)) return null;

  const extension = path.extname(nombre).toLowerCase();
  if (!tiposPermitidos[extension]) return null;

  const blob = (await obtenerContenedor()).getBlockBlobClient(nombre);

  try {
    return await blob.download();
  } catch (error) {
    if (error.statusCode === 404) return null;
    throw error;
  }
};

export const existeImagenAzure = async (nombre) => {
  if (!azureStorageHabilitado()) return false;

  if (nombre !== path.basename(nombre)) return false;

  const extension = path.extname(nombre).toLowerCase();

  if (!tiposPermitidos[extension]) return false;

  const blob = (await obtenerContenedor()).getBlockBlobClient(nombre);

  return await blob.exists();
};
