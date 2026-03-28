#!/usr/bin/env python3
"""
NodeAura Bittensor Subnet Validator
====================================
Reads weights from validator_weights.json (written by SubnetValidator.ts)
and submits them to the Bittensor network every ~20 minutes.

Setup:
    pip install bittensor python-dotenv
    btcli wallet new_coldkey --wallet.name nodeaura
    btcli wallet new_hotkey  --wallet.name nodeaura --wallet.hotkey validator
    btcli subnet register    --netuid <NETUID> --wallet.name nodeaura --wallet.hotkey validator

Run:
    python apps/validator/validator.py
"""

import bittensor as bt
import json
import os
import time
import logging
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format='{"ts":"%(asctime)s","level":"%(levelname)s","msg":"%(message)s"}'
)
log = logging.getLogger("nodeaura_validator")

NETUID           = int(os.getenv("BITTENSOR_NETUID", "0"))
WALLET_NAME      = os.getenv("BITTENSOR_WALLET_NAME", "nodeaura")
HOTKEY_NAME      = os.getenv("BITTENSOR_HOTKEY_NAME", "validator")
NETWORK          = os.getenv("BITTENSOR_NETWORK", "test")   # "test" or "finney"
WEIGHTS_FILE     = Path("validator_weights.json")
SUBMIT_INTERVAL  = 20 * 60   # seconds between weight submissions


def load_weights():
    if not WEIGHTS_FILE.exists():
        log.warning("validator_weights.json not found — waiting")
        return None
    with open(WEIGHTS_FILE) as f:
        data = json.load(f)
    age_secs = (time.time() * 1000 - data.get("timestamp", 0)) / 1000
    if age_secs > 3600:
        log.warning(f"weights are {age_secs:.0f}s old — may be stale")
    return data


def main():
    wallet    = bt.wallet(name=WALLET_NAME, hotkey=HOTKEY_NAME)
    subtensor = bt.subtensor(network=NETWORK)
    metagraph = subtensor.metagraph(netuid=NETUID)

    log.info(f"Validator starting | netuid={NETUID} network={NETWORK} hotkey={wallet.hotkey.ss58_address}")

    while True:
        try:
            metagraph.sync(subtensor=subtensor)
            data = load_weights()

            if data and data.get("hotkeys"):
                # Map EVM wallet addresses → Bittensor UIDs via metagraph
                uids:    list[int]   = []
                weights: list[float] = []

                for hotkey, weight in zip(data["hotkeys"], data["weights"]):
                    # Look up UID by coldkey address (EVM address registered as hotkey)
                    for uid, axon in enumerate(metagraph.axons):
                        if axon.hotkey.lower() == hotkey.lower():
                            uids.append(uid)
                            weights.append(weight / 65535)  # normalize back to 0–1
                            break

                if uids:
                    result = subtensor.set_weights(
                        netuid=NETUID,
                        wallet=wallet,
                        uids=uids,
                        weights=weights,
                        wait_for_inclusion=True,
                    )
                    log.info(f"weights_submitted | count={len(uids)} success={result}")
                else:
                    log.warning("no matching UIDs found in metagraph")

        except Exception as e:
            log.error(f"validator_error | {e}")

        log.info(f"sleeping {SUBMIT_INTERVAL}s until next submission")
        time.sleep(SUBMIT_INTERVAL)


if __name__ == "__main__":
    main()
