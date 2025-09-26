# Token Tipping DApp on Solana

This is an Anchor-based Solana smart contract program that implements a token tipping system, allowing users to send and withdraw SPL token tips securely using program derived accounts (PDAs).

---

## Project Overview

- Initialize a tip ledger PDA account per recipient to track tip totals.
- Send TOKEN tips to recipients that update their ledger stats.
- Withdraw accumulated tips from the ledger via authorized instructions.
- Secure access control and balance checks with Anchor's declarative accounts constraints.
- Tested with Anchor’s local validator and TypeScript integration tests.

---

## Prerequisites

- Rust (stable) and Solana CLI installed  
- Anchor framework installed (`cargo install --git https://github.com/coral-xyz/anchor anchor-cli --locked`)  
- Node.js and npm/yarn for client and tests  
- Optional: Visual Studio Code or another IDE

---

## Setup

1. Clone the repository  
2. Install dependencies

```bash
cd token_tipping_dapp
npm install
```

3. Build the program

```bash
anchor build
```

4. Run tests locally

```bash
anchor test
```

---

## Project Structure

- `programs/token_tipping_dapp/src/` — Solana program source code in Rust  
- `tests/` — TypeScript integration tests using Anchor testing framework  
- `Anchor.toml` — Anchor workspace configuration  
- `Cargo.toml` — Rust dependencies and toolchain settings

---

## Usage

After deployment, you can interact with the program via client scripts or UI using the Anchor-generated IDL and program ID. Refer to the tests for usage examples on instruction invocation with PDA account setup.

---

## Contributing

Contributions, issues, and feature requests are welcome. Feel free to fork and submit pull requests.

---

## License

This project is open source and available under the MIT License.
# token-tipping-dapp
