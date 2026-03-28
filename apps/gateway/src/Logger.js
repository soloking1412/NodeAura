"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
function log(level, message, meta) {
    const entry = {
        ts: new Date().toISOString(),
        level,
        msg: message,
        ...meta,
    };
    const line = JSON.stringify(entry);
    if (level === 'error') {
        process.stderr.write(line + '\n');
    }
    else {
        process.stdout.write(line + '\n');
    }
}
exports.logger = {
    info: (msg, meta) => log('info', msg, meta),
    warn: (msg, meta) => log('warn', msg, meta),
    error: (msg, meta) => log('error', msg, meta),
    debug: (msg, meta) => {
        if (process.env.LOG_LEVEL === 'debug')
            log('debug', msg, meta);
    },
};
//# sourceMappingURL=Logger.js.map