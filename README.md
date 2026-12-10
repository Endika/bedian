# Bedian

Crónicas de Eriodor: una aplicación web para jugar aventuras de rol en solitario, con un máster y compañeros de IA. Reglas basadas en el SRD 5.2.

## Cómo ejecutarla

```sh
npm ci
npm run dev
```

## Puertas de calidad

```sh
npm run format:check
npm run lint
npm run type:check
npm run knip
npm run test:coverage
npm run build
```

`build` falla si el JS inicial supera 250 KB gzip.

## Licencia

MIT. La atribución del SRD 5.2 (CC-BY-4.0) está en [NOTICE.md](NOTICE.md).
