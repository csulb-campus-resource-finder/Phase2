// src/phase2/utils/emailService.ts
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER || '',
    pass: process.env.EMAIL_PASS || '',
  },
});

export const sendRsvpConfirmation = async (
  userEmail: string,
  eventTitle: string,
  eventDate: string,
  eventLocation?: string,
  organization?: string
) => {
  const fromAddress =
    process.env.SMTP_FROM ||
    process.env.EMAIL_USER ||
    '"Campus Resource Finder" <noreply@csulb.edu>';

  const mailOptions = {
    from: fromAddress,
    to: userEmail,
    subject: `RSVP Confirmation: ${eventTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 2px solid #FFC72C; border-radius: 10px;">
        <h2 style="color: #002B49;">CSULB Campus Resource Finder 🎉</h2>
        <p>Hi there!</p>
        <p>Your RSVP for <strong>${eventTitle}</strong> is confirmed.</p>
        ${organization ? `<p>🏛️ <strong>Host:</strong> ${organization}</p>` : ''}
        <p>📅 <strong>Date:</strong> ${eventDate}</p>
        ${eventLocation ? `<p>📍 <strong>Location:</strong> ${eventLocation}</p>` : ''}
        <p>🏆 <strong>Reward:</strong> Perk Points have been added to your account!</p>
        <br />
        <p style="font-size: 12px; color: #666;">See you on campus!</p>
      </div>
    `,
  };

  return await transporter.sendMail(mailOptions);
};

export const sendClubRegistrationConfirmation = async (
  userEmail: string,
  clubName: string,
  role = 'MEMBER',
  category?: string,
  discordUrl?: string | null
) => {
  const fromAddress =
    process.env.SMTP_FROM ||
    process.env.EMAIL_USER ||
    '"Campus Resource Finder" <noreply@csulb.edu>';

  const mailOptions = {
    from: fromAddress,
    to: userEmail,
    subject: `Club Registration Confirmed: ${clubName}`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 2px solid #FFC72C; border-radius: 10px;">
        <h2 style="color: #002B49;">CSULB Campus Resource Finder 🤝</h2>
        <p>Hi there!</p>
        <p>Your registration for <strong>${clubName}</strong> is confirmed.</p>
        <p>👤 <strong>Membership Role:</strong> ${role}</p>
        ${category ? `<p>🏷️ <strong>Category:</strong> ${category}</p>` : ''}
        ${discordUrl ? `<p>💬 <strong>Discord Community:</strong> <a href="${discordUrl}">${discordUrl}</a></p>` : ''}
        <p>🏆 <strong>Reward:</strong> +20 Perk Points have been added to your account!</p>
        <br />
        <p style="font-size: 12px; color: #666;">Welcome to the club!</p>
      </div>
    `,
  };

  return await transporter.sendMail(mailOptions);
};

export const sendRewardRedemptionEmail = async (
  userEmail: string,
  rewardTitle: string,
  pointsSpent: number,
  remainingPoints: number
) => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: userEmail,
    subject: `Award Redeemed: ${rewardTitle}`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; border: 2px solid #FFC72C; border-radius: 10px;">
        <h2 style="color: #002B49;">CSULB Campus Resource Finder 🏆</h2>
        <p>Hi there!</p>
        <p>You have successfully redeemed the award <strong>${rewardTitle}</strong>.</p>
        <p>💎 <strong>Points Redeemed:</strong> ${pointsSpent} PTS</p>
        <p>⭐ <strong>Remaining Balance:</strong> ${remainingPoints} PTS</p>
        <br />
        <p style="font-size: 12px; color: #666;">Keep earning points across campus activities!</p>
      </div>
    `,
  };

  return await transporter.sendMail(mailOptions);
};