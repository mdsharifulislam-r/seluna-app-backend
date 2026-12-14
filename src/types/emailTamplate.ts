export type ICreateAccount = {
  name: string;
  email: string;
  otp: number;
};

export type IResetPassword = {
  email: string;
  otp: number;
  name?: string;
};

export type IWelcome = {
  name: string;
  email: string;
};

export type IPasswordChanged = {
  name?: string;
  email: string;
};
