import {
  ICreateAccount,
  IPasswordChanged,
  IResetPassword,
  IWelcome,
} from '../types/emailTamplate';

/* -------------------------------------------------------------------------- */
/*  Seluna brand tokens (same as the mobile app and admin panel)              */
/* -------------------------------------------------------------------------- */

const BRAND = {
  name: 'Seluna',
  tagline: 'Travel together, under the same moon.',
  bg: '#0E0A08',
  surface: '#17110D',
  surface2: '#1F1712',
  surface3: '#2A2019',
  border: '#33271F',
  borderStrong: '#4A392C',
  primary: '#C9A27E',
  primaryLight: '#E2C4A3',
  primaryDark: '#9A7456',
  gradTop: '#D8B593',
  gradBottom: '#B08866',
  onPrimary: '#1A120C',
  text: '#F4ECE3',
  textMuted: '#A8988A',
  textSubtle: '#6E6156',
  success: '#7BC59A',
  danger: '#E07A6B',
  font: "'Plus Jakarta Sans', 'Segoe UI', Helvetica, Arial, sans-serif",
};

const OTP_VALID_MINUTES = 3;

/* -------------------------------------------------------------------------- */
/*  Quotes: one is picked at random for each email                            */
/* -------------------------------------------------------------------------- */

type Quote = { text: string; author: string };

const QUOTES: Quote[] = [
  {
    text: 'I am not the same, having seen the moon shine on the other side of the world.',
    author: 'Mary Anne Radmacher',
  },
  { text: 'Not all those who wander are lost.', author: 'J.R.R. Tolkien' },
  { text: 'Life is either a daring adventure or nothing.', author: 'Helen Keller' },
  {
    text: 'Travel is fatal to prejudice, bigotry, and narrow-mindedness.',
    author: 'Mark Twain',
  },
  { text: 'Every journey is softer when another woman walks beside you.', author: 'Seluna' },
  { text: 'Same moon, new horizons, kindred souls.', author: 'Seluna' },
  { text: 'She packed her courage first. The rest fit around it.', author: 'Seluna' },
];

const pickQuote = (): Quote => QUOTES[Math.floor(Math.random() * QUOTES.length)];

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const firstName = (name?: string): string => {
  const first = (name || '').trim().split(/\s+/)[0];
  return first ? escapeHtml(first) : 'traveller';
};

const paragraph = (html: string) =>
  `<p style="margin:0 0 16px;font-family:${BRAND.font};font-size:15px;line-height:1.7;color:${BRAND.textMuted};">${html}</p>`;

const heading = (html: string) =>
  `<h1 style="margin:0 0 14px;font-family:${BRAND.font};font-size:24px;line-height:1.3;font-weight:700;color:${BRAND.text};">${html}</h1>`;

/** The code in a bronze-bordered box, easy to read and copy. */
const otpBlock = (otp: number | string) => `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:8px auto 10px;">
    <tr>
      <td align="center" bgcolor="${BRAND.surface2}" style="background-color:${BRAND.surface2};border:1px solid ${BRAND.borderStrong};border-radius:14px;padding:18px 30px;">
        <span style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:700;letter-spacing:10px;color:${BRAND.primaryLight};">${escapeHtml(otp)}</span>
      </td>
    </tr>
  </table>
  <p style="margin:0 0 24px;text-align:center;font-family:${BRAND.font};font-size:13px;color:${BRAND.textSubtle};">
    This code expires in <strong style="color:${BRAND.primary};">${OTP_VALID_MINUTES} minutes</strong>.
  </p>`;

/** Small tinted note box (security tips, warnings). */
const noteBlock = (html: string, accent: string = BRAND.primary) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px;">
    <tr>
      <td bgcolor="${BRAND.surface2}" style="background-color:${BRAND.surface2};border-left:3px solid ${accent};border-radius:10px;padding:14px 18px;font-family:${BRAND.font};font-size:13px;line-height:1.6;color:${BRAND.textMuted};">
        ${html}
      </td>
    </tr>
  </table>`;

/** Bullet list with a bronze moon marker. */
const featureList = (items: { title: string; body: string }[]) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;">
    ${items
      .map(
        item => `
    <tr>
      <td valign="top" width="28" style="padding:8px 0;font-size:16px;line-height:1.4;color:${BRAND.primary};">&#9790;</td>
      <td valign="top" style="padding:8px 0;font-family:${BRAND.font};font-size:14px;line-height:1.6;color:${BRAND.textMuted};">
        <strong style="color:${BRAND.text};font-weight:600;">${item.title}</strong><br />${item.body}
      </td>
    </tr>`
      )
      .join('')}
  </table>`;

/** The full email shell: preheader, logo, card, quote, footer. */
const layout = (opts: { preheader: string; content: string }) => {
  const quote = pickQuote();
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <meta name="supported-color-schemes" content="dark" />
  <title>${BRAND.name}</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    body { margin:0; padding:0; background-color:${BRAND.bg}; }
    a { color:${BRAND.primary}; }
    @media only screen and (max-width:620px) {
      .container { width:100% !important; }
      .card-pad { padding:28px 22px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${BRAND.bg};">
  <!-- preheader (inbox preview text) -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${BRAND.bg};">${escapeHtml(opts.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.bg}" style="background-color:${BRAND.bg};background-image:radial-gradient(120% 80% at 50% 0%, #2A1E16 0%, #120D0A 55%, #0B0807 100%);">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">

          <!-- logo -->
          <tr>
            <td align="center" style="padding:0 0 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" valign="middle" width="44" height="44" bgcolor="${BRAND.surface3}" style="width:44px;height:44px;background-color:${BRAND.surface3};border:1px solid ${BRAND.borderStrong};border-radius:12px;font-size:24px;line-height:44px;color:${BRAND.primary};">&#9790;</td>
                  <td style="padding-left:12px;font-family:${BRAND.font};font-size:20px;font-weight:600;letter-spacing:0.18em;color:${BRAND.primary};">SELUNA</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- card -->
          <tr>
            <td class="card-pad" bgcolor="${BRAND.surface}" style="background-color:${BRAND.surface};border:1px solid ${BRAND.border};border-radius:20px;padding:40px 40px 32px;box-shadow:0 10px 40px -12px rgba(201,162,126,0.18);">
              ${opts.content}
              <p style="margin:28px 0 0;font-family:${BRAND.font};font-size:14px;line-height:1.6;color:${BRAND.textMuted};">
                With warmth,<br />
                <span style="color:${BRAND.primary};font-weight:600;">The Seluna Team</span>
              </p>
            </td>
          </tr>

          <!-- quote -->
          <tr>
            <td align="center" style="padding:32px 24px 8px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="center" style="font-family:Georgia,'Times New Roman',serif;font-size:40px;line-height:20px;color:${BRAND.primaryDark};padding-bottom:6px;">&ldquo;</td>
                </tr>
                <tr>
                  <td align="center" style="font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:17px;line-height:1.6;color:${BRAND.primaryLight};padding:0 20px;">
                    ${escapeHtml(quote.text)}
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top:10px;font-family:${BRAND.font};font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.textSubtle};">
                    &mdash; ${escapeHtml(quote.author)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- divider -->
          <tr>
            <td align="center" style="padding:24px 0 0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="120">
                <tr><td height="1" bgcolor="${BRAND.borderStrong}" style="height:1px;line-height:1px;font-size:0;background-color:${BRAND.borderStrong};">&nbsp;</td></tr>
              </table>
            </td>
          </tr>

          <!-- footer -->
          <tr>
            <td align="center" style="padding:20px 24px 0;font-family:${BRAND.font};font-size:12px;line-height:1.7;color:${BRAND.textSubtle};">
              <span style="color:${BRAND.textMuted};">${BRAND.tagline}</span><br />
              A travel community made for women, by women.<br />
              &copy; ${year} ${BRAND.name}. All rights reserved.<br />
              <span style="font-size:11px;">This is an automated message. Please don't reply to this email.</span>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/* -------------------------------------------------------------------------- */
/*  Templates                                                                  */
/* -------------------------------------------------------------------------- */

/** Sign-up / unverified login / resend: email verification code. */
const createAccount = (values: ICreateAccount) => ({
  to: values.email,
  subject: `${values.otp} is your Seluna verification code`,
  html: layout({
    preheader: `Your Seluna verification code is ${values.otp}. It expires in ${OTP_VALID_MINUTES} minutes.`,
    content: `
      ${heading(`Welcome aboard, ${firstName(values.name)} &#10024;`)}
      ${paragraph(
        `You're one step away from joining a community of women who explore the world together. Enter this code in the app to verify your email:`
      )}
      ${otpBlock(values.otp)}
      ${noteBlock(
        `<strong style="color:${BRAND.text};">Didn't sign up?</strong> You can safely ignore this email. No account will be activated without this code.`
      )}`,
  }),
});

/** Forgot password / resend for a verified account: reset code. */
const resetPassword = (values: IResetPassword) => ({
  to: values.email,
  subject: `${values.otp} is your Seluna password reset code`,
  html: layout({
    preheader: `Use ${values.otp} to reset your Seluna password. It expires in ${OTP_VALID_MINUTES} minutes.`,
    content: `
      ${heading('Reset your password')}
      ${paragraph(
        `Hi ${firstName(values.name)}, we received a request to reset the password for your Seluna account. Enter this code in the app to continue:`
      )}
      ${otpBlock(values.otp)}
      ${noteBlock(
        `<strong style="color:${BRAND.text};">Didn't ask for this?</strong> Someone may have typed your email by mistake. Your password stays the same unless this code is used. Never share it with anyone, not even someone claiming to be from Seluna.`
      )}`,
  }),
});

/** Sent once the email is verified. */
const welcome = (values: IWelcome) => ({
  to: values.email,
  subject: `Welcome to Seluna, ${(values.name || '').trim().split(/\s+/)[0] || 'traveller'} \u{1F319}`,
  html: layout({
    preheader: 'Your account is verified. Your next adventure starts here.',
    content: `
      ${heading(`You're in, ${firstName(values.name)} &#127769;`)}
      ${paragraph(
        `Your email is verified and your Seluna account is ready. Here's what's waiting for you:`
      )}
      ${featureList([
        {
          title: 'Find your travel companions',
          body: 'Match with women heading to the same places, at the same time.',
        },
        {
          title: 'Plan trips together',
          body: 'Create a trip, invite your matches, and plan every stop as a group.',
        },
        {
          title: 'Join local events',
          body: 'Meet-ups, dinners and day trips hosted by the community.',
        },
        {
          title: 'Exclusive deals',
          body: 'Member-only offers on stays, experiences and more.',
        },
      ])}
      ${paragraph(
        `Start by completing your profile. A photo and a few words about your travel style help the right people find you.`
      )}`,
  }),
});

/** Sent after a password reset or change, as a security notice. */
const passwordChanged = (values: IPasswordChanged) => {
  const when = new Date().toUTCString();
  return {
    to: values.email,
    subject: 'Your Seluna password was changed',
    html: layout({
      preheader: 'Your Seluna password was just changed.',
      content: `
        ${heading('Your password was changed')}
        ${paragraph(
          `Hi ${firstName(values.name)}, this is a confirmation that the password for your Seluna account <strong style="color:${BRAND.text};">${escapeHtml(values.email)}</strong> was changed on <strong style="color:${BRAND.text};">${when}</strong>.`
        )}
        ${paragraph(`If this was you, there's nothing else to do.`)}
        ${noteBlock(
          `<strong style="color:${BRAND.danger};">Wasn't you?</strong> Reset your password right away from the app using "Forgot Password", and contact our support team so we can help secure your account.`,
          BRAND.danger
        )}`,
    }),
  };
};

export const emailTemplate = {
  createAccount,
  resetPassword,
  welcome,
  passwordChanged,
};
