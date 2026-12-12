// Small lists kept in this browser:
//   requests  open requests. The private key of a request never leaves this
//             storage; without it nobody can open the answer.
//   sent      secrets sent from here, with the token for the read receipt and
//             an optional note. Neither the secret nor its key is stored.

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

function makeStore(name) {
  const key = PREFIX + name;
  const all = () => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const save = (list) => {
    try {
      localStorage.setItem(key, JSON.stringify(list));
    } catch { /* storage blocked: the list lives for this page view only */ }
  };
  return {
    all,
    add: (entry) => save([entry, ...all()]),
    remove: (id) => save(all().filter((entry) => entry.id !== id)),
  };
}

export const requests = makeStore('requests');
export const sent = makeStore('sent');
