import { createSHA256 } from "hash-wasm";
self.onmessage = async ({ data: file }) => {
  try {
    const sha = await createSHA256();
    let last = 0;
    for (let n = 0; n < file.size; n += 2097152) {
      sha.update(
        new Uint8Array(await file.slice(n, n + 2097152).arrayBuffer()),
      );
      if (Date.now() - last > 300) {
        self.postMessage(Math.min(file.size, n + 2097152));
        last = Date.now();
      }
    }
    self.postMessage(sha.digest("hex") + "-" + file.lastModified);
  } catch {
    self.postMessage("");
  }
};
