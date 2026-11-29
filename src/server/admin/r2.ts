export async function deleteObject(bucket: R2Bucket, key: string | null): Promise<void> {
  if (key === null) return;
  try {
    await bucket.delete(key);
  } catch (error) {
    console.error("The photo object was not deleted", { key, error });
  }
}
