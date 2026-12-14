# Plant Systematics I Field Guide

Open `Field_Guide.html` directly in a browser. On Windows, `Open_Plant_Systematics_Study.cmd` also runs the editable site through a local Python server and opens `http://127.0.0.1:8766/`. Stop the local server with Ctrl+C in its terminal. The site has no package installation step.

## Study modes

- **Species** searches all 50 assigned species by scientific name or family. The visible-part filter relies on the reviewed photographs. Each species page shows the photo observations, source credits, and identification clues.
- **Tree Detective** selects ten specimens. Choose multiple choice or type the scientific name from memory.
- **Look-Alike Duel** uses the 28 validated questions. Choose one group or play all ten groups. The four study comparisons on the same page are ungraded. Tree Detective and Look-Alike Duel offer up to three letter reveals and report correct answers with hints separately.
- **Match the Specimen** presents three boards of three photographs each.
- **Same Deck Challenge** generates a shareable code. Send the code to friends using the same deck edition and use **Copy result** to compare scores. The code determines the question, photo, and answer order. Everyone plays without hints.

Use **Enlarge** to inspect a specimen photograph on a small screen.

## Photos and data

The site uses the Biofotoquiz source URLs and credits from the verified 50-species dataset. The archive contains the photo references. On the original computer, the guide can use the existing images in the adjacent ETH_MScLA working folders. On another computer, images can load from Biofotoquiz. To use an authorized local collection, place the original filenames in a `photos` folder beside the guide.

Replace `species.json` with the newest verified dataset when the source is updated, then run `python make_portable.py` to rebuild `Field_Guide.html`. The local server reads the JSON directly on each page load. The challenge edition identifier changes when the deck used by the challenge changes.

## GitHub Pages

Use **Settings → Pages → Deploy from a branch**, then select **main** and **/ (root)**. The root `index.html` is the hosted entry point. Pages uses the Biofotoquiz photo URLs directly, and image details link to the original records. The repository includes photo references and credits. Keep local photo copies in the ignored `photos` folder.

Plant the Site requires habitat evidence for scored questions. The current dataset leaves habitat, soil moisture, and pH unfilled.
