let database
function openDatabase() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open('echoai-demo-files', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Browser file storage is unavailable.'))
  }).catch(error => { database = null; throw error })
  return database
}
async function operation(mode, action) {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', mode)
    const request = action(transaction.objectStore('files'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = () => reject(new Error('Unable to save the file in this browser. Storage may be full.'))
    transaction.onabort = () => reject(new Error('Browser file storage was interrupted.'))
  })
}
export const saveBlob = (id, blob) => operation('readwrite', store => store.put(blob, id))
export const loadBlob = id => operation('readonly', store => store.get(id))
export const removeBlob = id => operation('readwrite', store => store.delete(id))
