# Testnet verification run (2026-12-19)

The Mora contract is deployed on Stellar testnet (Protocol 30):

- Contract ID: `CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU`
- Wasm hash: `1ea068042fec1dbfe209d6f9ae138ce60169f02f2561c91051bdc2a2ddd547d2`
- Token used: native XLM through its Stellar Asset Contract, `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`
- Accounts: sender `GASNWRWR7B7MAPOLX4JK4E56GJQB5MVW4XLIJQOEBA5APMLY243P5BC7`, recipient `GBQB6WD7DSZQJT2RIBXSFZJ75AWNCE5P4LEHUVTIGEHQTA6ELSZVRIGB`

| # | What happened | Transaction | Result |
|---|---|---|---|
| 0 | Send 10 XLM with a 10 minute window | [b5bd2d48…](https://stellar.expert/explorer/testnet/tx/b5bd2d484596ad20bdff6250c355e248540a5a7bce059894731677bfc56858e9) | Held by the contract |
| 0 | Sender undoes it | [c5b0e772…](https://stellar.expert/explorer/testnet/tx/c5b0e7725841f8257b0429f987804372ec81caf44b4c941fee5800dca8a5bce9) | **Undone**: full 10 XLM back to the sender |
| 1 | Send 5 XLM with a 20 second window | [9615dff3…](https://stellar.expert/explorer/testnet/tx/9615dff38990ee703c9a8da20481138b1bf97154d71d427f5cfde8af4421b667) | Held by the contract |
| 1 | Recipient (no special rights) finalizes after the deadline | [cb9ad617…](https://stellar.expert/explorer/testnet/tx/cb9ad617ad9066bf2f2b3d535ddd0ad16a00de25535cc41535ea633950451849) | **Final**: 5 XLM delivered |
| 2 | Send 3 XLM with a 24 hour window | [ca5014d1…](https://stellar.expert/explorer/testnet/tx/ca5014d10086ad8ad1523a62c84ad4c54be48462bc3f709410b1bef47e5a7338) | Held by the contract |
| 2 | Sender taps "Looks right" (`confirm`) | [b5183afc…](https://stellar.expert/explorer/testnet/tx/b5183afcdc40757c8885108db72c6f010b387f79034eaeb8105fdd7a9ad3a289) | **Final** early |
| – | Recipient turns on final-only mode | [67227663…](https://stellar.expert/explorer/testnet/tx/6722766383b8e4b64796909262cb3b2fc21561c8f4df662e233b5efe976455ae) | Recipient is now final-only |
| 3 | Send 2 XLM asking for a 24 hour window | [d3a66154…](https://stellar.expert/explorer/testnet/tx/d3a6615466bb9e5e679f05dcc2a782370135999459275554a11b06cdd9488286) | **Final** at once: a sender cannot undo a deposit to a final-only account, such as an exchange |

The contract also refused the following on testnet, with its own error codes:
- undoing a payment twice (`NotPending`, #4)
- finalizing before the deadline (`WindowOpen`, #6)
- undoing a payment that does not exist (`NotFound`, #3)

Measured fees: a send costs about 0.108 XLM, most of it storage rent for the payment record, and an undo about 0.0008 XLM.

## Storage extended for judging

On 19 December 2026, the contract instance and its code were extended by 1,000,000 ledgers (about 58 days), to ledger 7,333,334, so the contract stays live through judging even if nobody uses it.

| What | Transaction |
|---|---|
| Contract code (wasm `1ea06804…47d2`) | [d8b89c1c…](https://stellar.expert/explorer/testnet/tx/d8b89c1c2eaa701f72c94541c30c061090f831259989c0cac888322e81907dd8) |
| Contract instance | [a9b6d8ae…](https://stellar.expert/explorer/testnet/tx/a9b6d8ae9bbfa3097fa8f1ea1fa1e40fce8d00d399bc7dee7fcf8a5027e84888) |
