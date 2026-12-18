const DB_NAME = "prumo.formaturas.files";
const STORE = "students";
const PHOTOS = "photos";
const TEMPLATES = "templates";

type RecordedFile = {
  name: string;
  type: string;
  blob: Blob;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 3);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
      if (!request.result.objectStoreNames.contains(PHOTOS)) {
        request.result.createObjectStore(PHOTOS);
      }
      if (!request.result.objectStoreNames.contains(TEMPLATES)) {
        request.result.createObjectStore(TEMPLATES);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function cleanFileName(value: string): string | null {
  const base = value.split(/[/\\]/).pop()?.trim() ?? "";
  if (!base || base.length > 120 || base === "." || base === "..") return null;
  return base;
}

export async function saveStudentFile(id: string, file: File): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const recorded: RecordedFile = { name: file.name, type: file.type, blob: file };
      tx.objectStore(STORE).put(recorded, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadStudentFile(id: string): Promise<RecordedFile | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(id);
      request.onsuccess = () => resolve((request.result as RecordedFile | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveProfilePhoto(sellerId: string, file: Blob): Promise<void> {
  const copy = new Blob([await file.arrayBuffer()], { type: file.type || "image/jpeg" });
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const recorded: RecordedFile = { name: "perfil", type: copy.type, blob: copy };
      tx.objectStore(STORE).put(recorded, `profile/${sellerId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadProfilePhoto(sellerId: string): Promise<Blob | null> {
  const recorded = await loadStudentFile(`profile/${sellerId}`);
  return recorded?.blob ?? null;
}

export async function downloadStudentFile(id: string, fallbackName: string): Promise<"saved" | "example" | "missing"> {
  const recorded = await loadStudentFile(id);
  if (!recorded) return fallbackName ? "example" : "missing";
  const url = URL.createObjectURL(recorded.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = recorded.name || fallbackName || "arquivo";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  return "saved";
}

export async function saveMontagePhoto(montageId: string, photoId: string, blob: Blob): Promise<void> {
  const copy = new Blob([await blob.arrayBuffer()], { type: blob.type || "image/jpeg" });
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTOS, "readwrite");
      tx.objectStore(PHOTOS).put({ blob: copy }, `${montageId}/${photoId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadMontagePhoto(montageId: string, photoId: string): Promise<Blob | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PHOTOS, "readonly");
      const request = tx.objectStore(PHOTOS).get(`${montageId}/${photoId}`);
      request.onsuccess = () => {
        const stored = request.result as { blob?: Blob } | undefined;
        resolve(stored?.blob ?? null);
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveDiplomaFile(montageId: string, file: File): Promise<void> {
  const copy = new Blob([await file.arrayBuffer()], { type: file.type || "application/octet-stream" });
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const recorded: RecordedFile = { name: file.name, type: file.type, blob: copy };
      tx.objectStore(STORE).put(recorded, `diploma/${montageId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadDiplomaFile(montageId: string): Promise<RecordedFile | null> {
  return loadStudentFile(`diploma/${montageId}`);
}

export async function saveMontageTemplate(montageId: string, templateId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TEMPLATES, "readwrite");
      tx.objectStore(TEMPLATES).put({ blob }, `${montageId}/${templateId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadMontageTemplate(montageId: string, templateId: string): Promise<Blob | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TEMPLATES, "readonly");
      const request = tx.objectStore(TEMPLATES).get(`${montageId}/${templateId}`);
      request.onsuccess = () => {
        const row = request.result as { blob?: Blob } | undefined;
        resolve(row?.blob ?? null);
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function deleteMontagePhoto(montageId: string, photoId: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTOS, "readwrite");
      tx.objectStore(PHOTOS).delete(`${montageId}/${photoId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
