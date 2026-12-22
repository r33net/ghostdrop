// Small lists kept in this browser:
//   requests  open requests. The private key of a request never leaves this
//             storage; without it nobody can open the answer.
//   sent      secrets sent from here, with the token for the read receipt and
//             an optional note. Neither the secret nor its key is stored.
// add() throws when the browser does not keep an entry.

const PREFIX = 'ghostdrop-';

export function available() {
  try {
    localStorage.setItem(`${PREFIX}probe`, '1');
    localStorage.removeItem(`${PREFIX}probe`);
    return true;
  } catch {
    return false;
  }
}

/**
 * One localStorage key per entry ("ghostdrop-requests:<id>"). Two tabs adding
 * at the same time therefore never overwrite each other's list. Lists written
 * by older versions under "ghostdrop-requests" are still read and cleaned up.
 * add() throws when the browser does not keep the entry (storage full or
 * blocked), so the caller can react instead of showing a link without its key.
 */
function makeStore(name) {
  const legacy = PREFIX + name;
  const prefix = `${PREFIX}${name}:`;
  const read = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  };
  const all = () => {
    const found = new Map();
    try {
      const old = read(legacy);
      if (Array.isArray(old)) for (const entry of old) if (entry && entry.id) found.set(entry.id, entry);
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        const entry = read(key);
        if (entry && entry.id) found.set(entry.id, entry);
      }
    } catch {
      return [];
    }
    return [...found.values()].sort((a, b) => (b.created || 0) - (a.created || 0));
  };
  const add = (entry) => {
    const key = prefix + entry.id;
    const text = JSON.stringify(entry);
    localStorage.setItem(key, text);
    if (localStorage.getItem(key) !== text) throw new Error('storage');
  };
  const remove = (id) => {
    try {
      localStorage.removeItem(prefix + id);
      const old = read(legacy);
      if (Array.isArray(old) && old.some((entry) => entry && entry.id === id)) {
        const rest = old.filter((entry) => entry && entry.id !== id);
        if (rest.length) localStorage.setItem(legacy, JSON.stringify(rest));
        else localStorage.removeItem(legacy);
      }
    } catch { /* storage blocked: nothing to remove */ }
  };
  return { all, add, remove };
}

export const requests = makeStore('requests');
export const sent = makeStore('sent');
