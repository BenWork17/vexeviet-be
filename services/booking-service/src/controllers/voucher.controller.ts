import { Request, Response, NextFunction } from 'express';
import { voucherService, ValidateVoucherInput } from '../services/voucher.service';

export class VoucherController {
  list = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const vouchers = voucherService.listPublicVouchers();
      res.status(200).json({
        success: true,
        data: vouchers,
      });
    } catch (error) {
      next(error);
    }
  };

  validate = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const input = req.body as ValidateVoucherInput;
      const result = voucherService.validateVoucher(input);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}
