const DOWN_CODES=new Set(['ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EHOSTUNREACH','EPIPE','PROTOCOL_CONNECTION_LOST','PROTOCOL_SEQUENCE_TIMEOUT','ER_CON_COUNT_ERROR','ER_ACCESS_DENIED_ERROR','ER_BAD_DB_ERROR','ER_SERVER_SHUTDOWN']);
export const isDbDown=(e:any):boolean=>!!e&&(DOWN_CODES.has(String(e.code||''))||(e.fatal===true&&!!e.code)||(Array.isArray(e.errors)&&e.errors.some(isDbDown)));
export const DB_DOWN_MESSAGE='The database is not reachable right now. Please try again in a moment.';
export const errorStatus=(e:any)=>isDbDown(e)?503:500;
