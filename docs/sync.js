// Optional sign-in with Google that shares read marks between a visitor's devices.
// Setup: README.md, section "Read marks on several devices". If this is null, the site shows no sign-in button.
// The values are public by design: access is limited by firestore.rules and the project's authorized domains.
const FIREBASE = {
  apiKey: 'AIzaSyCtY-ni5OsXKdCKf45X1sRTFh4KdNGcM_A',
  authDomain: 'ai-news-3c7dc.firebaseapp.com',
  projectId: 'ai-news-3c7dc',
  appId: '1:1088786915254:web:150744e4e7c30e70edab17',
}

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1'
const PUSH_EVERY = 10_000 // ms; scrolling marks items one by one, and every push is a billed write
const PULL_EVERY = 60_000 // while the page is on screen
const PULL_ON_RETURN = 5_000 // coming back to the page fetches at once, but not more often than this

// localStorage: `syncOwner` is the account the local marks belong to, `syncOn` is set while signed in,
// `pending` holds marks not sent yet: id -> 'read', 'unread' or 'keep' (unread, and scrolling past doesn't change it).
const loadPending = () => { try { return JSON.parse(localStorage.getItem('pending')) ?? {} } catch { return {} } }
const savePending = marks => localStorage.setItem('pending', JSON.stringify(marks))
function applyTo({ read, keep }, marks) {
  for (const [id, mark] of Object.entries(marks)) {
    mark === 'read' ? read.add(id) : read.delete(id)
    mark === 'keep' ? keep.add(id) : keep.delete(id)
  }
}

// load() returns the local marks as { read, keep } sets, store() replaces them, trim() turns a set into
// the array worth keeping, onchange() is called when `signedIn`, `error` or `failed` changes.
export function createSync({ load, store, trim, onchange }) {
  let sdk, user, timer, busy, again, pulledAt = 0
  const sync = {
    enabled: !!FIREBASE,
    signedIn: !!FIREBASE && !!localStorage.getItem('syncOn'),
    email: '',
    error: '', // Firebase error code of the last failed sign-in
    failed: false, // the last exchange of marks didn't go through
    prepare, signIn, signOut, changed,
    start() {
      if (!FIREBASE) return
      if (sync.signedIn) prepare().catch(console.warn)
      const pull = age => { if (!document.hidden && Date.now() - pulledAt >= age) exchange() }
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) pull(PULL_ON_RETURN)
        else if (Object.keys(loadPending()).length) exchange()
      })
      addEventListener('focus', () => pull(PULL_ON_RETURN)) // switching windows on a computer doesn't hide the page
      addEventListener('online', exchange)
      setInterval(() => pull(PULL_EVERY), PULL_EVERY)
    },
  }

  // Firebase is loaded only for those who sign in: at page load when already signed in, otherwise when the button is about to be pressed.
  function prepare() {
    return (sdk ??= (async () => {
      const [{ initializeApp }, auth, db] = await Promise.all(['app', 'auth', 'firestore-lite'].map(m => import(`${SDK}/firebase-${m}.js`)))
      const app = initializeApp(FIREBASE)
      const loaded = { auth, db, session: auth.getAuth(app), store: db.getFirestore(app) }
      await new Promise(ready => auth.onAuthStateChanged(loaded.session, u => { onUser(u, loaded); ready() }))
      return loaded
    })().catch(e => { sdk = null; throw e }))
  }

  function onUser(u, loaded) {
    user = u && { uid: u.uid, doc: loaded.db.doc(loaded.store, 'users', u.uid) }
    sync.signedIn = !!u
    sync.email = u?.email ?? ''
    if (u) {
      const owner = localStorage.getItem('syncOwner')
      if (!owner) { // first sign-in here: what was read before it goes to the account
        const { read, keep } = load()
        savePending(Object.fromEntries([...[...read].map(id => [id, 'read']), ...[...keep].map(id => [id, 'keep'])]))
      } else if (owner !== u.uid) { // someone else's marks stay out of this account
        savePending({})
        store({ read: new Set(), keep: new Set() })
      }
      localStorage.setItem('syncOwner', u.uid)
      localStorage.setItem('syncOn', '1')
      exchange()
    } else localStorage.removeItem('syncOn')
    onchange()
  }

  async function signIn() {
    sync.error = ''
    try {
      const { auth, session } = await prepare()
      const google = new auth.GoogleAuthProvider()
      google.setCustomParameters({ prompt: 'select_account' })
      session.languageCode = document.documentElement.lang
      await auth.signInWithPopup(session, google)
    } catch (e) {
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return
      console.warn(e)
      sync.error = e.code || 'unknown'
      onchange()
    }
  }

  async function signOut() {
    try {
      const { auth, session } = await prepare()
      await exchange()
      await auth.signOut(session)
    } catch (e) { console.warn(e) }
  }

  // Marks made after signing out are remembered too, for the next sign-in to the same account.
  function changed(ids, mark) {
    if (!FIREBASE || !localStorage.getItem('syncOwner')) return
    savePending({ ...loadPending(), ...Object.fromEntries(ids.map(id => [id, mark])) })
    if (document.hidden) exchange()
    else if (user) timer ??= setTimeout(exchange, PUSH_EVERY)
  }

  // Sends pending marks and takes the account's ones. A failed exchange leaves the marks pending for the next one.
  async function exchange() {
    if (!user) return
    if (busy) { again = true; return busy }
    clearTimeout(timer)
    timer = null
    busy = run(user).then(() => false, e => { console.warn(e); return true }).then(failed => {
      if (failed === sync.failed) return
      sync.failed = failed
      onchange()
    })
    await busy
    busy = null
    if (again) { again = false; await exchange() }
  }
  async function run({ uid, doc }) {
    const { db, store: firestore } = await sdk
    const sent = loadPending()
    const parse = snap => ({ read: new Set(JSON.parse(snap.data()?.read ?? '[]')), keep: new Set(JSON.parse(snap.data()?.keep ?? '[]')) })
    // Marks are stored as JSON strings: a Firestore array would get an index entry for every id.
    const marks = Object.keys(sent).length
      ? await db.runTransaction(firestore, async tx => {
        const all = parse(await tx.get(doc))
        applyTo(all, sent)
        tx.set(doc, { read: JSON.stringify(trim(all.read)), keep: JSON.stringify(trim(all.keep)), updatedAt: db.serverTimestamp() })
        return all
      })
      : parse(await db.getDoc(doc))
    if (localStorage.getItem('syncOwner') !== uid) return // another account signed in meanwhile
    const rest = Object.fromEntries(Object.entries(loadPending()).filter(([id, mark]) => sent[id] !== mark))
    savePending(rest)
    applyTo(marks, rest)
    store(marks)
    pulledAt = Date.now()
  }

  return sync
}
