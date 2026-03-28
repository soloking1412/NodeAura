// PM2 ecosystem config for production deployments
module.exports = {
  apps: [
    {
      name: 'nodeaura-gateway',
      script: 'dist/index.js',
      cwd: '../apps/gateway',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        GATEWAY_PORT: 3001,
      },
      max_memory_restart: '1G',
      error_file: './logs/gateway-err.log',
      out_file: './logs/gateway-out.log',
    },
    {
      name: 'nodeaura-api',
      script: 'dist/index.js',
      cwd: '../apps/api',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        API_PORT: 3002,
      },
      max_memory_restart: '512M',
      error_file: './logs/api-err.log',
      out_file: './logs/api-out.log',
    },
    {
      // Plan B — Bittensor subnet validator (Python process)
      // Reads validator_weights.json written by SubnetValidator.ts
      // and submits weights to the Bittensor network every 20 minutes.
      name: 'nodeaura-bittensor-validator',
      script: 'validator.py',
      interpreter: 'python3',
      cwd: '../apps/validator',
      instances: 1,
      exec_mode: 'fork',
      env: {
        BITTENSOR_NETUID: process.env.BITTENSOR_NETUID || '0',
        BITTENSOR_NETWORK: process.env.BITTENSOR_NETWORK || 'finney',
        BITTENSOR_WALLET_NAME: process.env.BITTENSOR_WALLET_NAME || 'nodeaura',
        BITTENSOR_HOTKEY_NAME: process.env.BITTENSOR_HOTKEY_NAME || 'validator',
      },
      max_memory_restart: '256M',
      restart_delay: 5000,
      error_file: './logs/validator-err.log',
      out_file: './logs/validator-out.log',
    },
  ],
};
