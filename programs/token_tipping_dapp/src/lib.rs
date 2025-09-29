#![allow(unexpected_cfgs)]
#![allow(deprecated)]

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use anchor_spl::token::{transfer_checked, TransferChecked};

declare_id!("EhPUjWtvFueKgsaSEyyEdXbz95cvY6dCeCgdnJvua6dL");

#[program]
pub mod token_tipping_dapp {
    use super::*;

    pub fn initialize(ctx: Context<InitializeTipLedger>, bump: u8) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        // Get mutable reference to the tip ledger PDA account
        let tip_ledger: &mut Account<'_, TipLedger> = &mut ctx.accounts.tip_ledger;

        // Initialize the PDA state with default values
        tip_ledger.recipient = *ctx.accounts.recipient.key;
        tip_ledger.total_tips_received = 0;
        tip_ledger.tip_count = 0;
        tip_ledger.created_at = Clock::get()?.unix_timestamp;
        tip_ledger.bump = bump;

        msg!(
            "TipLedger initialized for recipient: {}",
            tip_ledger.recipient
        );
        Ok(())
    }

    pub fn send_tip(ctx: Context<SendTip>, amount: u64, message: String) -> Result<()> {
        // Validate input parameters
        require!(amount > 0, TippingError::InvalidAmount);
        require!(message.len() <= 200, TippingError::MessageTooLong);

        // Perform SPL token transfer via CPI
        let cpi_accounts: TransferChecked<'_> = TransferChecked {
            from: ctx.accounts.tipper_token_account.to_account_info(),
            mint: ctx.accounts.token_mint.to_account_info(),
            to: ctx.accounts.recipient_token_account.to_account_info(),
            authority: ctx.accounts.tipper.to_account_info(),
        };

        let cpi_program: AccountInfo<'_> = ctx.accounts.token_program.to_account_info();
        let cpi_ctx: CpiContext<'_, '_, '_, '_, TransferChecked<'_>> =
            CpiContext::new(cpi_program, cpi_accounts);
        transfer_checked(cpi_ctx, amount, ctx.accounts.token_mint.decimals)?;

        // Update tip ledger
        let tip_ledger: &mut Account<'_, TipLedger> = &mut ctx.accounts.tip_ledger;
        tip_ledger.total_tips_received = tip_ledger
            .total_tips_received
            .checked_add(amount)
            .ok_or(TippingError::ArithmeticOverflow)?;
        tip_ledger.tip_count = tip_ledger
            .tip_count
            .checked_add(1)
            .ok_or(TippingError::ArithmeticOverflow)?;
        msg!(
            "Tip sent: {} tokens from {} to {}",
            amount,
            ctx.accounts.tipper.key(),
            ctx.accounts.recipient.key()
        );
        Ok(())
    }

    pub fn withdraw_tips(ctx: Context<WithdrawTips>, amount: u64) -> Result<()> {
        // Validate input parameters
        require!(amount > 0, TippingError::InvalidAmount);
        msg!(
            "Withdrawing {} tokens to recipient {}",
            amount,
            ctx.accounts.recipient.key()
        );

        // Prepare the CPI context for the token transfer
        let cpi_accounts: Transfer<'_> = Transfer {
            from: ctx.accounts.tip_ledger.to_account_info(),
            to: ctx.accounts.recipient.to_account_info(),
            authority: ctx.accounts.tip_ledger.to_account_info(),
        };

        // First bind the Pubkey to keep it alive
        let recipient_pubkey = ctx.accounts.recipient.key();
        // Then borrow a reference to the byte slice safely
        let recipient_key: &[u8] = recipient_pubkey.as_ref();

        let seeds: &[&[u8]] = &[
            b"tip_ledger".as_ref(),
            recipient_key,
            &[ctx.bumps.tip_ledger][..], // convert array to slice here
        ];

        let cpi_program: AccountInfo<'_> = ctx.accounts.token_program.to_account_info();
        let signer_seeds: &[&[&[u8]]] = &[seeds];

        token::transfer(
            CpiContext::new_with_signer(cpi_program, cpi_accounts, signer_seeds),
            amount,
        )?;

        // Update the tip ledger to reflect the withdrawal
        let tip_ledger: &mut Account<'_, TipLedger> = &mut ctx.accounts.tip_ledger;
        tip_ledger.total_tips_received = tip_ledger
            .total_tips_received
            .checked_sub(amount)
            .ok_or(TippingError::InsufficientBalance)?;

        msg!(
            "Withdrawal succesful. New total_tips_received: {}",
            tip_ledger.total_tips_received
        );

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(bump: u8)]
pub struct InitializeTipLedger<'info> {
    /// CHECK: This account is not read or written, only used for PDA derivation
    pub recipient: UncheckedAccount<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init,
        seeds = [b"tip_ledger", recipient.key().as_ref()],
        bump,
        payer = payer,
        space = 8 + TipLedger::INIT_SPACE,
    )]
    pub tip_ledger: Account<'info, TipLedger>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SendTip<'info> {
    #[account(mut)]
    pub tipper: Signer<'info>,

    /// CHECK: Validated through has_one constraint
    pub recipient: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [b"tip_ledger", recipient.key().as_ref()],
        bump = tip_ledger.bump,
        has_one = recipient,
    )]
    pub tip_ledger: Account<'info, TipLedger>,

    #[account(mut)]
    pub tipper_token_account: Account<'info, TokenAccount>,

    #[account(mut)]
    pub recipient_token_account: Account<'info, TokenAccount>,

    pub token_mint: Account<'info, Mint>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(bump: u8, amount: u64)]
pub struct WithdrawTips<'info> {
    pub recipient: Signer<'info>,

    #[account(
        mut,
        seeds = [b"tip_ledger", recipient.key().as_ref()],
        bump,
        has_one = recipient @ TippingError::UnauthorizedWithdrawal,
        constraint = tip_ledger.total_tips_received >= amount @ TippingError::InsufficientBalance
    )]
    pub tip_ledger: Account<'info, TipLedger>,

    pub token_mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = token_mint,
        token::authority = recipient
    )]
    pub recipient_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// Data Structures
#[account]
#[derive(InitSpace)]
pub struct TipLedger {
    pub recipient: Pubkey,
    pub total_tips_received: u64,
    pub tip_count: u32,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct TipRecord {
    pub tipper: Pubkey,
    pub recipient: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

// Custom Errors
#[error_code]
pub enum TippingError {
    #[msg("Tip amount must be greater than zero")]
    InvalidAmount,
    #[msg("Message too long, maximum 200 characters allowed")]
    MessageTooLong,
    #[msg("Arithmetic overflow occured")]
    ArithmeticOverflow,
    #[msg("Unauthorized withdrawal attempt")]
    UnauthorizedWithdrawal,
    #[msg("Insufficient balance for this operation")]
    InsufficientBalance,
}
