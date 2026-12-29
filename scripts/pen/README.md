# The pen reader: where its digits come from

`seen-measure-pen-task.md`. The reader in `src/lib/pen/` is the one in the task's mockup
(`docs/tasks/reference/seen-measure-pen-mockup.html`), moved as it was. Its weights are
`src/lib/pen/penModel.json`: two small networks of 57 KB together, stored as int8.

## The networks and what they learned from

| Set | Trained on | Licence | Status |
|---|---|---|---|
| `w` (1 2 3) | MNIST: handwritten digits, Yann LeCun, Corinna Cortes and Christopher Burges | Creative Commons Attribution-Share Alike 3.0 (as published with the dataset) | Commercial use is allowed with attribution. Whether «share alike» reaches a model trained on it is a legal question: **the founder should confirm before launch.** |
| `a` (١ ٢ ٣) | 17 print fonts, distorted by machine. The mockup does not say which fonts. | **Not known** | Each font's licence needs checking, or the network retrained on data whose licence is known. Not measured on handwriting yet (phase 0). |

- **MADBase** (Arabic handwritten digits) is **not used**: it has no clear commercial licence.
- No training script is in the repository: the weights came with the mockup. Retraining on the
  phase 0 samples (the task's «درّب مرة ثانية») needs a training setup that is not here yet.
  If the gate fails, that is the point to stop and decide with the founder.

## Measuring (phase 0)

1. On staging, `/measurements/pen-samples`: each writer picks «كاتب 1/2/3» and the digits, writes
   the 40, and saves the file. The file holds strokes only, no name.
2. The files go to `docs/founder/pen/` (outside git).
3. `npx tsx scripts/pen/accuracy.ts` reads them all in Chromium with the app's own reader and prints
   the gate per digit set, per writer and per way of writing; `--write` puts it in
   `docs/reports/pen-accuracy.md`.
4. `--synthetic` runs machine-drawn digits through the same path (it decides nothing), and
   `--compare-mockup` checks that the port reads every sample exactly as the mockup does.
