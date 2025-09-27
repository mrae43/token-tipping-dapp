import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { TokenTippingDapp } from "../target/types/token_tipping_dapp";
import { expect } from "chai";

describe("token_tipping_dapp", () => {
  // Configure the client to use the local cluster.
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.tokenTippingDapp as Program<TokenTippingDapp>;

  it("Initializes tip ledger PDA with correct default values", async () => {
    // Generate recipient Keypair (payer can be workspace wallet)
    const recipient = anchor.web3.Keypair.generate();

    // Calculate PDA
    const [tipLedgerPda, bump] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("tip_ledger"), recipient.publicKey.toBuffer()],
      program.programId
    );
    // Add your test here.
    // Call initialize instruction
    const accounts = {
      payer: provider.wallet.publicKey,
      recipient: recipient.publicKey,
      tipLedger: tipLedgerPda,
      systemProgram: anchor.web3.SystemProgram.programId,
    };

    await program.methods
      .initialize(bump)
      .accounts(accounts)
      .rpc();

    // Fetch the tip ledger account data
    const tipLedgerAccount = await program.account.tipLedger.fetch(tipLedgerPda);

    // Assertions
    expect(tipLedgerAccount.recipient.toBase58() == recipient.publicKey.toBase58());
    expect(tipLedgerAccount.totalTipsReceived.toNumber() == 0);
    expect(tipLedgerAccount.tipCount == 0);
    expect(tipLedgerAccount.bump == bump);
    // createdAt is timestamp, so just check it's a reasonably recent number
    const now: number = Math.floor(Date.now() / 1000);
    expect(tipLedgerAccount.createdAt.toNumber() >= (now - 60));
    expect(tipLedgerAccount.createdAt.toNumber() <= now);

    console.log("Tip ledger initialized correctly at PDA:", tipLedgerPda.toBase58());
  });
});
