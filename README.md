[# 🏴‍☠️ Point Widget

A comprehensive crypto portfolio management dashboard, designed to help users track and value their digital assets across multiple protocols and early-stage projects.

## 🌟 What It Does

Point Widget is an innovative portfolio tracker that goes beyond traditional crypto portfolio management by allowing users to:

- **Track Multi-Protocol Assets**: Automatically fetch and display asset holdings across different DeFi protocols
- **Manage Project Points & Tokens**: Add and value early-stage project points/tokens that aren't yet listed on exchanges
- **Custom Valuation Models**: Configure FDV-based pricing for unlisted assets using project fundamentals
- **Visual Portfolio Analytics**: Interactive pie charts showing asset distribution and total portfolio value
- **Real-time Data Integration**: Connect with blockchain APIs to fetch live portfolio data

## 🚀 Key Features

### 📊 Portfolio Visualization
- Interactive pie charts powered by Recharts
- Real-time asset distribution across protocols
- Clean, modern UI with responsive design

### 🎯 Project Point Management
- Track points from airdrops, testnets, and early participation
- Custom pricing models based on project FDV and token allocation
- Automatic point price calculations: `(FDV × Token%) ÷ Total Points`

### 💼 Multi-Protocol Support
- Integration with Octav API for cross-chain portfolio data
- Support for Ethereum and other EVM networks
- Automatic asset aggregation and valuation

### 🔧 Advanced Configuration
- Editable project parameters (FDV, token percentage, total points)
- Local storage persistence for custom configurations
- Batch operations for managing multiple projects

## 🏃‍♂️ Tech Stack

- Next.js 15 with App Router
- React 19
- Tailwind CSS v4
- Shadcn UI
- TypeScript
- Radix UI primitives
- React Query for data fetching

### Installation

First, install the dependencies:

```bash
pnpm install
```

Then, run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Environment Setup

Create a `.env.local` file in the root directory with the following variables:

```env

# Octav API Key (REQUIRED for Octav API)
# Get your API key at https://data.octav.fi
OCTAV_API_KEY=your_octav_api_key_here
# Optional. Supply only data intended for public display.
POINTS_SNAPSHOT_FILE=
NEXT_PUBLIC_WALLET_ADDRESS="your_wallet_address_here"
```

## Using the widget

Set `NEXT_PUBLIC_WALLET_ADDRESS` to one EVM wallet at build time. The portfolio
and point balances load independently. The former Extended rewards program
is closed. No exchange credential is needed.

1. Enter a manual holding or publish a snapshot. Older balances remain
   available for review and can include examples. Use **Copy as manual**
   only after verifying the wallet and quantity.
2. Enter a scenario name, assumed FDV, allocation percentage and total
   points. Price per point is `FDV × (percentage / 100) ÷ total points`.
3. Select a scenario on a holding to include its estimated value in the
   chart. Manual and published rows remain separate. Select just one if
   they represent the same holding.

### Published data

Optionally set the server's `POINTS_SNAPSHOT_FILE` to a readable JSON file.
The server reads it on request and returns the normalized fields for the
configured wallet. This endpoint is public. Never supply credentials.

```json
{
  "account": "0x0000000000000000000000000000000000000011",
  "provider": "Example",
  "release": "season-1",
  "observedAt": "2026-10-20T00:00:00Z",
  "points": [{ "id": "reward", "name": "Example points", "quantity": "17" }]
}
```

Choose **Refresh balances** to load new quantities. A failed read excludes
published estimates until a valid response arrives. A new wallet, provider,
release or instrument requires its own scenario selection. See [point provenance](docs/points-provenance.md).

### Checks

With Node 22 run `pnpm test` and `pnpm lint`. Configure a test wallet, then run
`pnpm build` and `pnpm test:layout` with Playwright Chromium installed.

## Historical screenshots

The following examples show the previous version.

![One Missing Project Configuration](./docs/extended_only.jpg)

![All Configurations Set](./docs/both_points.jpg)

]()
