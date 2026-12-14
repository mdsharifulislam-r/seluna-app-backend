import Stripe from 'stripe';
import stripe from '../config/stripe';
import { handleSubscriptionCreated } from './handleSubscriptionCreated';

export const handlePurchaseCheckout = async (data: Stripe.Checkout.Session) => {
  try {
    if (data.mode !== 'subscription' || !data.subscription) {
      return;
    }

    const stripeSubscription = await stripe.subscriptions.retrieve(
      data.subscription as string
    );
    await handleSubscriptionCreated(stripeSubscription);
  } catch (error) {
    console.log(error);
  }
};
