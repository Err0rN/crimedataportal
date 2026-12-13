import type { NextFunction, Request, Response } from 'express';

export function errors(err: any, _req: Request, res: Response, _next: NextFunction) {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'ERR_FILE_FORMAT: Uploaded file exceeds the maximum allowed size',
    });
  }
  if (err.code === 11000) {
    const keys = Object.keys(err.keyPattern || {});
    let msg = 'Duplicate record already exists';
    if (keys.includes('username')) msg = 'A user with this username already exists';
    else if (keys.includes('code')) msg = 'A master entry with this code already exists';
    else if (keys.includes('data.FIR_Number')) {
      msg = 'A record with this FIR number already exists for this Police Station and Year';
    }
    return res.status(409).json({ error: msg });
  }
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Unexpected server error' });
}
