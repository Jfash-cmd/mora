# Mora

Stellar payments with an undo window. Built for Stellar Hacks: Full Orbit.

> The full README is being written. Until then, the essentials are below.

## How to run

Requires Node 22.12 or later.

```sh
npm install
npm run demo
```

Open http://127.0.0.1:5173 and click **Set up the demo**. Everything runs against Stellar testnet. The app and the keeper start together. The keeper is the service that finalizes payments when their window closes.

## On-chain

- Contract (testnet): `CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU`
- Transactions that verify each path: [docs/testnet-run.md](docs/testnet-run.md)
