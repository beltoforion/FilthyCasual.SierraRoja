# Sierra Roja

**[Download Sierra Roja for Windows or Linux (x64)](https://github.com/beltoforion/FilthyCasual.SierraRoja/releases/latest)**

Extract the archive and run `Sierra Roja.exe` on Windows or `./sierra-roja` on Linux. Press **F11** for fullscreen.

Drive through the sandstone arch at Arco Rojo, skim past the pier at Costa Clara, or fly up the river between granite cliffs. Sierra Roja is an open-world driving game rendered with 3D Gaussian splats and WebGL 2.

![A red sports car approaching the sandstone arch at Arco Rojo](docs/images/arco-rojo.jpg)

- **Switch vehicles on the move.** Choose a sports car, a rally car, or a light aircraft. Drive into deep water and your car transforms into a speedboat.
- **Explore on your own terms.** Follow the roads out of Puerto Sol, go off-road, or use the world map to jump between landmarks. Change the weather and time of day as you go.
- **Reshape the landscape.** Trigger successive eruptions, open several fissures, or launch a second tsunami while the first is still flooding the coast. Waves combine and carry sediment back out to sea.
- **Watch the water cycle.** Rain and snowmelt feed streams and flood low ground. Follow the flood on the map and watch reeds and water lilies colonize lingering pools. Your browser saves water levels and plant growth locally.

<p>
  <img src="docs/images/rally.jpg" width="49%" alt="Orange rally car on a forest trail in autumn">
  <img src="docs/images/costa-clara.jpg" width="49%" alt="Speedboat leaving a wake beside the pier at Costa Clara">
  <img src="docs/images/granite-valley.jpg" width="49%" alt="Light aircraft following the river through Valle del Granito">
  <img src="docs/images/fissure.jpg" width="49%" alt="Aerial view of lava erupting along La Grieta">
</p>

## Run in a browser

The screenshots and features above show the [development build](https://github.com/beltoforion/FilthyCasual.SierraRoja/tree/engine-phase-0). To play it, use Git and Python 3.

```sh
git clone --branch engine-phase-0 https://github.com/beltoforion/FilthyCasual.SierraRoja.git
cd FilthyCasual.SierraRoja
python3 serve.py
```

On Windows, run `py serve.py` instead of the last command.

Open [Sierra Roja](http://127.0.0.1:8173/) in a browser with WebGL 2 enabled.

| Keys | Action |
| --- | --- |
| **W A S D** or **arrow keys** | Drive, steer the boat, or pitch and bank the plane |
| **E / Q** | Increase or decrease aircraft throttle |
| **T** | Switch vehicles |
| **M** | Open the map and fast travel |
| **C / G** | Cycle views or toggle the free camera |

[Technical notes (German)](docs/technical-notes.de.md)

## Credits

[Tree scan](https://sketchfab.com/3d-models/tree-scaniverse-3d-gaussian-splat-ply-6fa62a71aa184963a5082c4436e07920) by Kana (@kana2205), adapted for two levels of detail. Valley forest cover uses [ESA WorldCover 2021](https://doi.org/10.5281/zenodo.7254221) and the Sentinel-2 annual median. © ESA WorldCover project 2021. Contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium. Both sources are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
