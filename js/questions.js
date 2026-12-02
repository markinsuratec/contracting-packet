// Background & Legal Questions (verbatim from the 26DEC contracting packet).
// "sub" = indented follow-up items under the numbered question.
window.BG_QUESTIONS = [
  { id: "1", t: "Have you ever been charged or convicted of, or pled guilty or no contest to, any felony, misdemeanor, federal/state insurance and/or securities or investments regulations or statutes?" },
  { id: "1A", sub: 1, t: "Have you ever been convicted of, or pled guilty or no contest to, any felony?" },
  { id: "1B", sub: 1, t: "Have you ever been convicted of, or pled guilty or no contest to, any misdemeanor?" },
  { id: "1C", sub: 1, t: "Have you ever been convicted of, or pled guilty or no contest to, a violation of federal or state securities or investment-related regulations?" },
  { id: "1D", sub: 1, t: "Have you ever been convicted of, or pled guilty or no contest to, a violation of state insurance department regulation or statute?" },
  { id: "1E", sub: 1, t: "Has any foreign government, court, regulatory agency, or exchange ever entered an order against you related to income investments or fraud?" },
  { id: "1F", sub: 1, t: "Have you ever been charged with a felony?" },
  { id: "1G", sub: 1, t: "Have you ever been charged with a misdemeanor?" },
  { id: "1H", sub: 1, t: "Have you ever been on probation?" },
  { id: "2", t: "Have you ever been, or are you currently being investigated, have any pending indictments, lawsuits, or have you ever been in a lawsuit with an insurance company?" },
  { id: "2A", sub: 1, t: "Are you currently under investigation by any legal or regulatory agency?" },
  { id: "2B", sub: 1, t: "Have you been under investigation by any insurance company?" },
  { id: "2C", sub: 1, t: "Have you ever been, or are you currently involved in any pending indictments, lawsuits, civil judgements or other legal proceedings (civil or criminal) (you may omit family court)?" },
  { id: "2D", sub: 1, t: "Have you ever been named as a defendant or co-defendant in a lawsuit, or have you ever sued or been sued by an insurance company?" },
  { id: "3", t: "Have you ever been alleged to have engaged in any fraud?" },
  { id: "4", t: "Have you ever been found to have engaged in any fraud?" },
  { id: "5", t: "Has any insurance or financial services company or broker-dealer terminated your contract or appointment or permitted you to resign for reason other than lack of sales?" },
  { id: "5A", sub: 1, t: "Were you fired because you were accused of violating insurance or investment-related statutes, regulations, rules, or industry standards of conduct?" },
  { id: "5B", sub: 1, t: "Were you fired because you were accused of fraud or the wrongful taking of property?" },
  { id: "5C", sub: 1, t: "Failure to supervise in connection with insurance or investment-related statutes, regulations, rules, or industry standards of conduct?" },
  { id: "6", t: "Have you ever had an appointment with any insurance company denied or terminated for cause? (If you have been reported to Vector One, answer YES)" },
  { id: "7", t: "Does any insurer, insured, or other person claim any commission chargeback or other indebtedness from you as a result of any insurance transactions or business? (If you have been reported to Vector One, answer YES)" },
  { id: "8", t: "Has any lawsuit or claim ever been made against you, your surety company, or errors and omissions insurer, arising out of your sales or practices, or have you been refused surety bonding or E&O coverage?" },
  { id: "8A", sub: 1, t: "Has a bonding or surety company ever denied, paid on, or revoked a bond for you?" },
  { id: "8B", sub: 1, t: "Has any Errors & Omissions company ever denied, paid claims on, or cancelled your coverage?" },
  { id: "9", t: "Have you ever had an insurance or securities license denied, suspended, cancelled, or revoked?" },
  { id: "10", t: "Has any state or federal regulatory body found you to have been a cause of an investment or insurance-related business having its authorization to do business denied, suspended, revoked, or restricted?" },
  { id: "11", t: "Has any state or federal regulatory agency revoked or suspended your license as an attorney, accountant, or federal contractor?" },
  { id: "12", t: "Has any state or federal regulatory agency found you to have made a false statement or omission or been dishonest, unfair, or unethical?" },
  { id: "13", t: "Have you ever had any interruptions in licensing?" },
  { id: "14", t: "Has any state, federal, or self-regulatory agency filed a complaint against you, fined, sanctioned, censured, penalized, or otherwise disciplined you for a violation of their regulations or state or federal statutes?" },
  { id: "14A", sub: 1, t: "Has any regulatory body ever sanctioned, censured, penalized, or otherwise disciplined you?" },
  { id: "14B", sub: 1, t: "Has any state, federal, or self-regulatory agency filed a complaint against you, fined, or sanctioned you?" },
  { id: "14C", sub: 1, t: "Have you ever been the subject of a consumer-initiated complaint?" },
  { id: "15", t: "Have you personally, or any insurance or securities brokerage firm with whom you have been associated, filed a bankruptcy petition, or declared bankruptcy?" },
  { id: "15A", sub: 1, t: "Have you personally filed a bankruptcy petition or declared bankruptcy?" },
  { id: "15B", sub: 1, t: "Has any insurance or securities brokerage firm, with whom you have been associated, filed a bankruptcy petition, or been declared bankrupt, either during your association with them or within 5 years after termination of such an association?" },
  { id: "15C", sub: 1, t: "Is the bankruptcy pending?" },
  { id: "16", t: "Are there any unsatisfied judgements or liens against you?" },
  { id: "17", t: "Are you connected in any way with a bank, savings & loan association, or other lending or financial institution?" },
  { id: "18", t: "Have you ever used any other names or aliases?" },
  { id: "19", t: "Do you have any unresolved matters pending with the Internal Revenue Service?" }
];

window.ATTESTATION =
  "I attest that the information I have provided is true to the best of my knowledge. I acknowledge that if any information changes, I will notify my agency office within 5 days of such change. Further, I understand that my agency may contact me when I need to answer carrier-specific questions.";

window.EFT_AUTH =
  "By signing below, I hereby authorize the Company to initiate credit entries and, if necessary, adjustments for credit entries in error to the checking and/or savings account indicated on this form. This authority is to remain in full effect until the Company has received written notice from me for its termination. I understand that this authorization is subject to the terms of any agent or representative contract, commission agreement, or loan agreement that I may have now, or in the future, with the Company.";

// Text after "I, <name>," in the Signature Authorization page.
window.SIGAUTH_BODY =
  "hereby authorize SuranceBay, LLC and its general agency customers (the “Authorized Parties”) to affix or append a copy of my signature, as set forth below, to any and all required signature fields on forms and agreements of any insurance carrier (a “Carrier”) designated by me through the SureLC software or through any other means, including without limitation, by e-mail or orally. The Authorized Parties shall be permitted to complete and submit all such forms and agreements on my behalf for the purpose of becoming authorized to sell Carrier insurance products. I hereby release, indemnify and hold harmless the Authorized Parties against any and all claims, demands, losses, damages, and causes of action, including expenses, costs and reasonable attorneys’ fees which they may sustain or incur as a result of carrying out the authority granted hereunder. By my signature below, I certify that the information I have submitted to the Authorized Parties is correct to the best of my knowledge and acknowledge that I have read and reviewed the forms and agreements which the Authorized Parties have been authorized to affix my signature. I agree to indemnify and hold any third party harmless from and against any and all claims, demands, losses, damages, and causes of action, including expenses, costs and reasonable attorneys’ fees which such third party may incur as a result of its reliance on any form or agreement bearing my signature pursuant to this authorization. Please sign in the center of the box below. Please use BLACK ink.";

window.US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","PR","GU","VI"];
