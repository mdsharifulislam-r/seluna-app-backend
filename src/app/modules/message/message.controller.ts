import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { MessageService } from './message.service';
import catchAsync from '../../../shared/catchAsync';
import { getMultipleFilesPath } from '../../../shared/getFilePath';
import sendResponse from '../../../shared/sendResponse';



const sendMessage = catchAsync(async (req: Request, res: Response) => {
  const user = (req.user as any).id;


  let image = getMultipleFilesPath(req.files, 'image');
  const docs = getMultipleFilesPath(req.files, 'doc');

  const payload = {
    ...req.body,
    image: image || [],
    sender: user,
    docs: docs || [],
  };

  const saved = await MessageService.sendMessageToDB(payload);
  sendResponse(res, {
    statusCode: StatusCodes.OK,
    success: true,
    message: 'Send Message Successfully',
    // the stored message (superset of the request payload: adds _id, seenBy, createdAt…)
    data: saved,
  });
});

const getMessage = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id;


  const query = req.query;
  const user = (req.user as any);
  const messages = await MessageService.getMessageFromDB(id, query, user);
  sendResponse(res, {
    statusCode: StatusCodes.OK,
    success: true,
    message: 'Message Retrieve Successfully',
    data: messages,
    pagination: messages.pagination,
  });
});

export const MessageController = { sendMessage, getMessage };
