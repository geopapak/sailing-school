# Έρευνα: βάση εφαρμογής (S-006)

**Ημερομηνία:** 2026-11-29. Πρώτος γύρος. Συμπληρώνει τα ADR 0001–0003 και το `2026-11-accounts-goals-progress.md`.
**Ισχύς:** Α = επίσημη πηγή που διαβάστηκε · Β = σύνοψη αναζήτησης, η πηγή δεν ανοίχτηκε · Γ = δική μας εκτίμηση ή μέτρηση.

## Ερωτήσεις
1. Πότε χάνεται η πρόοδος στη συσκευή; 2. Πώς ενημερώνεται η εφαρμογή χωρίς να διακόπτει παιχνίδι; 3. Τι αντέχει το CDN; 4. Ποια εργαλεία; 5. Πώς προστατεύουμε την αλυσίδα κατασκευής και πόσο κοστίζει το CI;

## Ευρήματα
### Αποθήκευση
- Safari: 7 ημέρες χωρίς αλληλεπίδραση → σβήνονται IndexedDB, localStorage, service worker και cache. Η εφαρμογή **από την αρχική οθόνη εξαιρείται** ([WebKit](https://webkit.org/tracking-prevention/)). **Α**
- Τα δεδομένα της αρχικής οθόνης είναι **απομονωμένα από το Safari** (ίδια σελίδα). **Α** → όποιος παίξει στο Safari και μετά εγκαταστήσει, πιθανότατα ξεκινά από το μηδέν. Δεν δοκιμάστηκε σε συσκευή.
- `persist()`: κριτήρια, με παράδειγμα την αρχική οθόνη ([WebKit, 10/8/2023](https://webkit.org/blog/14403/updates-to-storage-policy/)). **Α**, αλλά παλιό. Μια τρίτη σελίδα λέει ότι αρνείται πάντα στο iOS: δεν τη δεχόμαστε, θέλει δοκιμή.
- Δύο καρτέλες: η παλιά πρέπει να κλείνει τη σύνδεση στο `versionchange`, αλλιώς η αναβάθμιση περιμένει ([W3C](https://www.w3.org/TR/IndexedDB/)). **Β**
- Χαμένη σύνδεση IndexedDB στο iOS («Connection to Indexed Database server lost»): το ζήτημα έκλεισε ως αλλαγή του iOS (17.6/18), αλλά υπάρχουν αναφορές ότι συνεχίζει ως 10/10/2025, και ότι ούτε νέο άνοιγμα ούτε ανανέωση βοηθά πάντα ([WebKit](https://bugs.webkit.org/show_bug.cgi?id=273827)). **Α** → μνήμη, νέα προσπάθεια, καθαρό μήνυμα, αντίγραφο και χωρίς συσκευή.
- `durability: strict`: η συναλλαγή ολοκληρώνεται αφού επιβεβαιωθεί η εγγραφή ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/durability)). **Α**

### Ενημέρωση
- `vite-plugin-pwa`: το `autoUpdate` μπορεί να χάσει ό,τι είναι σε εξέλιξη, και η αλλαγή από `autoUpdate` σε `prompt` αργότερα είναι δύσκολη. Το `cleanupOutdatedCaches` μένει ενεργό ([1](https://vite-pwa-org.netlify.app/guide/prompt-for-update), [2](https://vite-pwa-org.netlify.app/guide/auto-update)). **Α** → `prompt` από την αρχή.
- Μετά από νέα έκδοση, παλιές σελίδες μπορεί να ζητήσουν κομμάτια που σβήστηκαν: γεγονός `vite:preloadError`, και `no-cache` στο HTML ([Vite](https://vite.dev/guide/build)). **Α**

### CDN
- Στατικά αρχεία: αιτήσεις δωρεάν και χωρίς όριο, χωρίς χρέωση αποθήκευσης ([χρεώσεις](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)). **Α** (επιβεβαιώνει το ADR 0001)
- Δωρεάν πλάνο: 20.000 αρχεία ανά έκδοση, 25 MiB ανά αρχείο ([όρια](https://developers.cloudflare.com/workers/platform/limits/)). **Α**
- Προεπιλογή `max-age=0, must-revalidate`. Για αρχεία με hash χρειάζεται `immutable` στο `_headers`, το οποίο δεν ισχύει σε απαντήσεις κώδικα ([κεφαλίδες](https://developers.cloudflare.com/workers/static-assets/headers/)). **Α**
- Pages ή Workers: δεν βρέθηκε ρητή επίσημη σύσταση.

### Εργαλεία
npm, 29/11/2026 (Γ, εντολή `npm view`): React 19.3.1, Vite 8.4.0, vite-plugin-pwa 2.0.0 (δέχεται Vite 8), Vitest 5.1.2, Playwright 1.65.1, idb 8.0.4, Dexie 4.4.7, Zod 4.6.7, TypeScript 7.0.2. Άδειες MIT, Apache-2.0 ή ISC.
- Vite 8: Node 20.19+ ή 22.12+, προεπιλογή Safari 16.4+, Chrome 111+ ([Vite](https://vite.dev/blog/announcing-vite8), [μετάβαση](https://vite.dev/guide/migration)). **Β**
- TypeScript 7.0 (8/7/2026) χωρίς API: το typescript-eslint 8.63 δεν το δέχεται ([ανακοίνωση](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [ζήτημα](https://github.com/typescript-eslint/typescript-eslint/issues/12518)). **Β**, μπορεί να άλλαξε → ξεκινάμε με 6.x.
- React: 42–66 KB συμπιεσμένα ανά τρόπο μέτρησης, το Preact αρκετές φορές μικρότερο. **Β**, οι πηγές διαφωνούν. Χωρά στα 300 KB του ADR 0001, άρα το ADR δεν αλλάζει.
- idb περίπου 3 KB, Dexie αρκετά μεγαλύτερο. **Β**, οι αριθμοί διαφωνούν.
- Μέτρο σύγκρισης: τα πρωτότυπα είναι 19 και 26 KB συμπιεσμένα, όλα μαζί. **Γ**

### Ασφάλεια κατασκευής και CI
- Actions με πλήρες SHA, `GITHUB_TOKEN` μόνο ανάγνωση ([GitHub](https://docs.github.com/en/actions/reference/security/secure-use)). **Α**
- npm 11: υπάρχουν `ignore-scripts` και `min-release-age` σε ημέρες ([τεκμηρίωση](https://docs.npmjs.com/cli/v11/using-npm/config)). Διαβάστηκε σε σύνοψη, μικρότερη βεβαιότητα. Επιθέσεις μέσα από CI συνέχισαν το 2026 ([Unit 42](https://unit42.paloaltonetworks.com/monitoring-npm-supply-chain-attacks/)). **Β**
- CI: δημόσιο repo δωρεάν. Ιδιωτικό στο δωρεάν πλάνο: 12 $ τον μήνα, με $0,006/λεπτό στο Linux ([χρεώσεις](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). **Α** → περίπου 2.000 λεπτά (υπολογισμός δικός μας).

## Δεν βρέθηκε ή δεν ελέγχθηκε
Συμπεριφορά `persist()` και εγκατάστασης σε σημερινό iOS, συχνότητα σβησίματος στην πράξη, επίσημο μέγεθος idb/Dexie, περιορισμοί σχολικών tablet.

## Τι αλλάζει σε εμάς
1. Πριν από την οδηγία «βάλ' την στην αρχική οθόνη» προτείνουμε **αντίγραφο**, και η πρώτη εκκίνηση εκεί προτείνει **«Φέρε αντίγραφο»**.
2. Ενημέρωση μόνο με επιλογή του χρήστη, ποτέ μέσα σε παιχνίδι ή κουίζ.
3. Χαμένο κομμάτι → μήνυμα και μία επαναφόρτωση, ποτέ ατέρμονη.
4. `idb`, TypeScript 6.x, Zod μόνο στους ελέγχους περιεχομένου (δεν φτάνει στον χρήστη).
5. Εκδόσεις κλειδωμένες, τουλάχιστον 14 ημερών, χωρίς install scripts.
