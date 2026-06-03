# Agent Instructions

## Stack
- Node.js v20+ ESM only (`"type": "module"` in package.json)
- ethers.js v6 — semua BigInt math pakai `parseUnits`/`formatUnits`
- Aerodrome CL (concentrated liquidity) bukan V2 classic pool

## Hard Rules
- Jangan pakai `require()` — ESM only
- Jangan floating point untuk token amounts
- Semua tx harus ada gas estimation dulu sebelum kirim
- Private key hanya dari `.env`, tidak boleh hardcode
- Retry logic wajib ada di setiap RPC call

## File yang TIDAK boleh diubah
- `.env` (hanya `.env.example`)
- `state.json` (generated at runtime)