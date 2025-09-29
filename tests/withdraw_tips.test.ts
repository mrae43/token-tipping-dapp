import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TokenTippingDapp } from "../target/types/token_tipping_dapp";
import { createMint, createAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { assert } from "chai";

describe("withdraw_tips", () => {
  // Setup provider and program once per file
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.tokenTippingDapp as Program<TokenTippingDapp>;

  it("withdraws tokens correctly from tip ledger PDA to recipient", async () => {
    // Arrange
    // (your test setup)
    const tipper = anchor.web3.Keypair.generate();
    const recipient = anchor.web3.Keypair.generate();

    // 2. Airdrop SOL to tipper (so tipper can pay for fees)
    const signature = await provider.connection.requestAirdrop(tipper.publicKey, anchor.web3.LAMPORTS_PER_SOL);
    const { blockhash, lastValidBlockHeight } = await provider.connection.getLatestBlockhash();
    await provider.connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");

    // 3. Create Mint
    const mint = await createMint(
      provider.connection,
      tipper,
      tipper.publicKey,
      null,
      6
    );

    // 4. Create tipper associated token account
    const tipperTokenAccount = await createAssociatedTokenAccount(
      provider.connection,
      tipper,
      mint,
      tipper.publicKey,

    )

    // 5. Create recipient associated token account
    const recipientTokenAccount = await createAssociatedTokenAccount(
      provider.connection,
      tipper,
      mint,
      tipper.publicKey,
    );

    // 6. Derive the recipient's tip ledger PDA, and create it via initialize
    const [tipLedgerPda, bump] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("tip_ledger"), recipient.publicKey.toBuffer()],
      program.programId
    );

    const account = {
      tipLedger: tipLedgerPda,
      payer: tipper.publicKey,
      recipient: recipient.publicKey,
      systemProgram: anchor.web3.SystemProgram.programId
    }

    await program.methods
      .initialize(bump)
      .accounts(account)
      .signers([tipper])
      .rpc();

    // Mint some tokens directly to the tip ledger PDA's token account (simulate tips collected)
    await mintTo(
      provider.connection,
      tipper,
      mint,
      tipperTokenAccount,
      tipper,
      1_000_000 // 1 token with 6 decimals
    )
  })
})