const mongoose = require('mongoose');
const { dbUrl } = require('./serve');
const { logger } = require('../utils/logger');

function maskMongoUri(rawUri) {
    try {
        const parsed = new URL(rawUri);
        const authPrefix = parsed.username ? `${parsed.username}:***@` : '';
        return `${parsed.protocol}//${authPrefix}${parsed.host}${parsed.pathname}`;
    } catch {
        return '<invalid-mongo-uri>';
    }
}

function connectDb(success) {
    const safeUrl = maskMongoUri(dbUrl);
    mongoose.connect(dbUrl).catch((error) => {
        console.error(`数据库连接失败 (${safeUrl}):`, error.message);
        logger.error(`数据库连接失败 (${safeUrl}): ${error.message}`, error);
    });

    mongoose.connection.once('open', () => {
        console.log(`数据库连接成功 (${safeUrl})`);
        if (typeof success === 'function') {
            success();
        }
    });
    mongoose.connection.on('error', (error) => {
        console.error(`数据库连接失败 (${safeUrl}):`, error?.message || error);
        logger.error(`数据库连接失败 (${safeUrl}): ${error?.message || error}`, error);
    });
    mongoose.connection.on('close', () => {
        console.log('数据库连接关闭');
    });
    mongoose.connection.on('disconnected', () => {
        console.log('数据库连接断开');
    });
}

connectDb.maskMongoUri = maskMongoUri;
module.exports = connectDb;