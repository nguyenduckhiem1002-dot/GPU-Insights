# Local 3D boards

The comparison and price values apply to a chip and memory size, not to a specific board vendor. The studio photo and optional GLB are illustrations of the **exact SKU** shown in the caption. See `src/server/boards.ts` for the curated map and photo credits. The public checkout links to original product images hosted by GearVN, MSI and ASUS rather than copying their image files into the repository. Add local references only if you have redistribution rights.

Place each verified, self-contained, licensed binary glTF here **before building or starting Next.js**:
- `msi-rtx-5090-ventus-3x-oc.glb` — MSI RTX 5090 VENTUS 3X OC 32G
- `asus-prime-rx-9070-xt-oc.glb` — ASUS PRIME-RX9070XT-O16G
- `sparkle-arc-b580-twinstar-oc.glb` — SPARKLE Arc B580 TWINSTAR OC 12GB

Do not use a Meshy preview URL or another board's model. Check geometry, materials, dimensions, camera angle, external references and license before distributing a model. Target a few MB for mobile. The server only advertises the 3D button for installed GLBs. No WebGL bundle or model is requested until a user presses it. A loading error returns to the photo without disabling the rest of the page.

To check: open the GPU detail page and the matching home tab. Verify no model request in the network panel before clicking Xem 3D. Rotate and zoom, click Xem ảnh, then verify a different card never retains a previous model. Test a failed load (block the GLB request) and reduced-motion mode.
