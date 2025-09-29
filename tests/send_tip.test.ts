import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TokenTippingDapp } from "../target/types/token_tipping_dapp";
import { createMint, createAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { assert } from "chai";

// Optional: Helper function imports
// import { createMint, createAssociatedTokenAccount, mintTo } from "@solana/spl-token";

describe("send_tip", () => {
  // Setup provider and program once per file
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.tokenTippingDapp as Program<TokenTippingDapp>;

  // Add test cases below
  it("Sends a tip to a recipient and updates the ledger correctly", async () => {
    // Arrange
    // (your test setup)
    const tipper = anchor.web3.Keypair.generate();
    const recipient = anchor.web3.Keypair.generate();

    // 2. Airdrop SOL to tipper (so tipper can pay for fees)
    const signature = await provider.connection.requestAirdrop(tipper.publicKey, anchor.web3.LAMPORTS_PER_SOL);
    const { blockhash, lastValidBlockHeight } = await provider.connection.getLatestBlockhash();
    await provider.connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight}, "confirmed");

    // 3. Create SPL token mint
    const mint = await createMint(
      provider.connection,
      tipper,             // payer authority
      tipper.publicKey,   // payer authority
      null,               // freeze authority (optional)
      6                   // decimals
    );

    // 4. Create token accounts for tipper and recipient
    const tipperTokenAccount = await createAssociatedTokenAccount(
      provider.connection,
      tipper,
      mint,
      tipper.publicKey
    );

    const recipientTokenAccount = await createAssociatedTokenAccount(
      provider.connection,
      tipper,
      mint,
      recipient.publicKey
    );

    // Act
    // (call your instruction)
    await mintTo(
      provider.connection,
      tipper,
      mint,
      tipperTokenAccount,
      tipper.publicKey,
      1_000_000 // send 1 token (decimals = 6)
    );

    // 6. Derive the recipient's tip ledger PDA, and create it via initialize
    const [tipLedgerPda, bump] = await anchor.web3.PublicKey.findProgramAddressSync(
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

    // 7. Call send_tip with a valid amount and message
    const amount = new anchor.BN(1000); // micro-tokens (0.001 SPL if decimals=6)
    const message = "Great Job!";

    const send_tip_account = {
      tipper: tipper.publicKey,
      recipient: recipient.publicKey,
      tipLedger: tipLedgerPda,
      tipperTokenAccount: tipperTokenAccount,
      recipientTokenAccount: recipientTokenAccount,
      tokenMint: mint,
      tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
    }

    await program.methods
      .sendTip(amount, message)
      .accounts(send_tip_account)
      .signers([tipper])
      .rpc();

    // Assert
    // (check effects)

    // 8. Assert balances and ledger state
    // Confirm recipient token account received the tokens
    const tipperTokenBalance = await provider.connection.getTokenAccountBalance(tipperTokenAccount);
    const recipientTokenBalance = await provider.connection.getTokenAccountBalance(recipientTokenAccount);

    assert.strictEqual(Number(tipperTokenBalance.value.amount), 999_000); // 1_000_000 - 1,000
    assert.strictEqual(Number(recipientTokenBalance.value.amount), 1_000);

    // Confirm ledger updated
    const tipLedger = await program.account.tipLedger.fetch(tipLedgerPda);
    assert.strictEqual(tipLedger.totalTipsReceived.toNumber(), 1000);
    assert.strictEqual(tipLedger.tipCount, 1);

    console.log("Tip sent successfully! Updated balances and ledger verified.");
  });
});
