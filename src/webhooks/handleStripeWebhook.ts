import { Request, Response } from 'express';
import stripe from '../config/stripe';
import config from '../config';
import { handlePurchaseCheckout } from '../handlers/handlePurchaseCheckout';
import {
  handleSubscriptionCreated,
  handleSubscriptionDeleted,
} from '../handlers/handleSubscriptionCreated';

export const handleStripeWebhook = async (req: Request, res: Response) => {
  try {
    const sig = req.headers['stripe-signature'];
    const event = stripe.webhooks.constructEvent(
      req.body,
      sig!,
      config.stripe.webhook_secret!
    );

    switch (event.type) {
      case 'checkout.session.completed':
        await handlePurchaseCheckout(event.data.object);
        break;
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    res.status(200).json({ received: true });
  } catch (error) {
    console.log(error);
    res.status(400).json({ success: false, message: 'Webhook error' });
  }
};
