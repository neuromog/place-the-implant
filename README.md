# Place the Implant

Try it: https://neuromog.github.io/place-the-implant/

Drag a brain implant onto a 3D brain, then steer a cursor with the signal it picks up. You can also explore what each brain region does.

## Run it

```
npm install
npm run dev
```

The site is served from `docs/`. Run `npm run build` to update it.

## Credits

- Brain: Colin 27, McGill University (notice in public/licenses)
- Hand area: average fMRI peak from PMC6675158, Table 2
- Blood vessels are generated for illustration
- Region names: Desikan-Killiany atlas, grouped and simplified. Each region links to its source in src/regions.js
- Game signals: simulated in src/decoder.js, with the papers it is based on
- Fonts: Barlow and Michroma (SIL Open Font License)
