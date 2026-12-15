const CLOUD_EXAM_DURATION_SECONDS = 120 * 60; // 120 minutes (2 hours)

// Section 1: 10 Cloud Computing MCQs (includes 4 multi-select checkbox questions)
const CLOUD_MCQS = [
  {
    id: 'cc1',
    section: 'Cloud Computing',
    type: 'multi',
    question: 'Which of the following are essential characteristics of Cloud Computing defined by NIST? (Select all that apply)',
    options: [
      'On-demand self-service',
      'Mandatory upfront purchase of physical data center racks',
      'Broad network access',
      'Rapid elasticity and measured service'
    ],
    correctIndices: [0, 2, 3]
  },
  {
    id: 'cc2',
    section: 'Cloud Computing',
    type: 'single',
    question: 'In Cloud Computing, shifting from buying expensive physical servers upfront to paying based on usage is known as moving from:',
    options: [
      'OpEx to CapEx',
      'CapEx (Capital Expenditure) to OpEx (Operational Expenditure)',
      'SaaS to IaaS',
      'Public Cloud to Private Cloud'
    ],
    correctIndices: [1]
  },
  {
    id: 'cc3',
    section: 'Cloud Computing',
    type: 'multi',
    question: 'Which of the following are standard Cloud Deployment Models? (Select all that apply)',
    options: [
      'Public Cloud',
      'Private Cloud',
      'Hybrid Cloud',
      'Offline Desktop Cloud'
    ],
    correctIndices: [0, 1, 2]
  },
  {
    id: 'cc4',
    section: 'Cloud Computing',
    type: 'single',
    question: 'Which cloud service model provides virtualized compute, storage, and networking resources where you manage the operating system and applications?',
    options: [
      'SaaS (Software as a Service)',
      'PaaS (Platform as a Service)',
      'IaaS (Infrastructure as a Service)',
      'FaaS (Function as a Service) only'
    ],
    correctIndices: [2]
  },
  {
    id: 'cc5',
    section: 'Cloud Computing',
    type: 'multi',
    question: 'Which of the following are common disadvantages or challenges of Cloud Computing? (Select all that apply)',
    options: [
      'Dependency on stable internet connectivity',
      'Potential vendor lock-in when migrating between providers',
      'Unexpected cost overruns if unused resources stay running',
      'Inability to scale resources quickly'
    ],
    correctIndices: [0, 1, 2]
  },
  {
    id: 'cc6',
    section: 'Cloud Computing',
    type: 'single',
    question: 'A developer wants to deploy a web application directly without managing underlying servers, OS updates, or runtime patching. Which service model fits best?',
    options: [
      'IaaS',
      'PaaS',
      'SaaS',
      'On-Premises Colocation'
    ],
    correctIndices: [1]
  },
  {
    id: 'cc7',
    section: 'Cloud Computing',
    type: 'single',
    question: 'Gmail, Microsoft 365, and Salesforce—where end users simply log in through a web browser without managing infrastructure or app code—are examples of:',
    options: [
      'IaaS',
      'PaaS',
      'SaaS',
      'Private Hardware Hosting'
    ],
    correctIndices: [2]
  },
  {
    id: 'cc8',
    section: 'Cloud Computing',
    type: 'multi',
    question: 'Which statements accurately describe a Hybrid Cloud architecture? (Select all that apply)',
    options: [
      'It combines private/on-premises infrastructure with public cloud resources',
      'Sensitive data can remain on-premises while extra traffic bursts to public cloud',
      'It requires zero network communication between private and public environments',
      'It enables workload portability across private and public clouds'
    ],
    correctIndices: [0, 1, 3]
  },
  {
    id: 'cc9',
    section: 'Cloud Computing',
    type: 'single',
    question: 'What does Resource Pooling mean in Cloud Computing?',
    options: [
      'Every customer receives an isolated physical building with zero virtualization',
      'Provider computing resources are pooled to serve multiple customers dynamically using multi-tenancy',
      'Customers must buy physical hard drives before launching a server',
      'Bandwidth is locked permanently for one user only'
    ],
    correctIndices: [1]
  },
  {
    id: 'cc10',
    section: 'Cloud Computing',
    type: 'single',
    question: 'What is Measured Service in Cloud Computing?',
    options: [
      'Charging all customers the exact same annual fee regardless of usage',
      'Automatically monitoring, metering, and billing resource usage (compute, storage, bandwidth) per customer',
      'Measuring the physical weight of server racks',
      'Limiting accounts to one login per week'
    ],
    correctIndices: [1]
  }
];

// Section 2: 10 AWS Introduction MCQs
const AWS_MCQS = [
  {
    id: 'aws1',
    section: 'AWS Introduction',
    type: 'single',
    question: 'Why was Amazon Web Services (AWS) originally created in the early 2000s before launching publicly in 2006?',
    options: [
      'To replace personal desktop operating systems like Windows',
      'Amazon built standardized, scalable internal infrastructure to solve its own e-commerce scaling problems and offered it to other businesses on demand',
      'To manufacture consumer Wi-Fi routers',
      'To distribute offline software DVDs'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws2',
    section: 'AWS Introduction',
    type: 'single',
    question: 'What major traditional IT problem did AWS solve for startups and enterprises?',
    options: [
      'Eliminated the need for writing application code',
      'Eliminated months of hardware procurement delays and huge upfront server costs by providing instant pay-as-you-go IT infrastructure',
      'Removed the need for internet connectivity',
      'Automatically fixed bugs inside JavaScript files'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws3',
    section: 'AWS Introduction',
    type: 'single',
    question: 'What is an AWS Region?',
    options: [
      'A single server rack inside a local office',
      'A separate geographic area around the world where AWS clusters multiple isolated Availability Zones',
      'A currency setting on the billing page',
      'An antivirus plugin installed on a laptop'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws4',
    section: 'AWS Introduction',
    type: 'single',
    question: 'What is an AWS Availability Zone (AZ)?',
    options: [
      'One or more discrete data centers with redundant power, networking, and connectivity within an AWS Region',
      'An entire continent like Asia or Europe',
      'A user\'s home router access point',
      'A monthly AWS tax invoice'
    ],
    correctIndices: [0]
  },
  {
    id: 'aws5',
    section: 'AWS Introduction',
    type: 'single',
    question: 'Why should critical production applications be deployed across multiple Availability Zones in an AWS Region?',
    options: [
      'To intentionally waste server budget',
      'For high availability and fault tolerance so a failure in one data center does not take down the application',
      'Because AWS limits each AZ to one single user',
      'To turn off encryption automatically'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws6',
    section: 'AWS Introduction',
    type: 'single',
    question: 'What does Scalability mean in AWS?',
    options: [
      'Running servers at 100% capacity permanently even with zero traffic',
      'The ability to increase or decrease compute/storage capacity (scaling up/down or out/in) to handle changing workloads',
      'Locking server size permanently so it can never be upgraded',
      'Copying backups onto physical USB drives'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws7',
    section: 'AWS Introduction',
    type: 'single',
    question: 'Which statement accurately describes AWS cloud market share globally?',
    options: [
      'AWS holds less than 2% of the cloud market',
      'AWS holds the largest global cloud infrastructure market share (around 30%–33%), ahead of Microsoft Azure and Google Cloud',
      'AWS operates only in one single city',
      'AWS exited the cloud computing market in 2018'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws8',
    section: 'AWS Introduction',
    type: 'single',
    question: 'Which of the following is a real disadvantage or risk teams must manage when using AWS?',
    options: [
      'Provisioning a virtual server takes 6 months',
      'Cost overruns if idle resources are left running, service complexity, and misconfiguration risks',
      'AWS cannot host web applications or databases',
      'AWS offers zero global Regions'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws9',
    section: 'AWS Introduction',
    type: 'single',
    question: 'What is the role of MFA (Multi-Factor Authentication) in AWS?',
    options: [
      'To increase network download bandwidth',
      'To require an extra verification factor (such as an authenticator app OTP or hardware key) in addition to a password',
      'To automatically compress files in S3',
      'To let 50 people share a single password safely'
    ],
    correctIndices: [1]
  },
  {
    id: 'aws10',
    section: 'AWS Introduction',
    type: 'single',
    question: 'Which set accurately lists key characteristics of AWS?',
    options: [
      '5-year mandatory hardware leases, manual server delivery, single data center',
      'On-demand self-service, global Regions & AZs, rapid elasticity, and pay-as-you-go pricing',
      'Offline-only execution with no API access',
      'Zero automation capabilities'
    ],
    correctIndices: [1]
  }
];

// Section 3: 20 AWS IAM Service MCQs (Users, Groups, Policy Types, JSON & Visual Editor — NO Roles)
const IAM_MCQS = [
  {
    id: 'iam1',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What is the main purpose of the AWS IAM (Identity and Access Management) service?',
    options: [
      'To design frontend HTML and CSS layouts',
      'To securely manage authentication (who can sign in) and authorization (what actions/resources they can access) in AWS',
      'To increase EC2 CPU speed',
      'To register internet domain names'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam2',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Why should we create IAM Users for daily work instead of giving team members the AWS Root Account?',
    options: [
      'The Root Account cannot view EC2 or S3 services',
      'The Root Account has unrestricted full control (including billing and account deletion); IAM Users allow least-privilege access and individual auditing',
      'The Root Account automatically deletes itself after 7 days',
      'IAM Users do not need passwords or access keys'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam3',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Scenario: You want to grant AmazonS3FullAccess to 30 developers in your AWS account. What is the best and cleanest way to do this?',
    options: [
      'Share the Root Account email and password with all 30 developers',
      'Create an IAM Group (e.g., Developers), attach the AmazonS3FullAccess policy to the group, and add all 30 IAM Users to that group',
      'Write 30 identical inline JSON policies one by one on each user',
      'Send your personal Secret Access Key in a group chat'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam4',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Which statement about AWS IAM scope and cost is correct?',
    options: [
      'IAM is Region-specific and costs $5 per user per month',
      'IAM is a global service (applies across your AWS account) and is available at no additional charge',
      'IAM only works in us-east-1 for Enterprise plans',
      'IAM charges per JSON line in a policy'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam5',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Which three core IAM components are primarily used to organize human identities and their permissions?',
    options: [
      'VPC, Subnet, Internet Gateway',
      'IAM Users, IAM Groups, and IAM Policies',
      'S3 Buckets, EBS Volumes, Snapshots',
      'CloudFront, Route 53, Elastic Load Balancer'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam6',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Which statement about IAM Groups is TRUE?',
    options: [
      'An IAM Group can be placed inside another IAM Group (nested groups)',
      'An IAM Group holds IAM Users only and cannot contain other IAM Groups',
      'An IAM User can only belong to 1 IAM Group maximum',
      'You sign in to the AWS Console directly as an IAM Group without any IAM User'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam7',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'When a brand-new IAM User is created with no group and no attached policies, what permissions does the user have?',
    options: [
      'Full AdministratorAccess by default',
      'Read-only access to all AWS services',
      'Implicit Deny — zero permissions to any AWS resource until explicitly allowed',
      'Full access to S3 only'
    ],
    correctIndices: [2]
  },
  {
    id: 'iam8',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What are the three types of IAM Policies in AWS?',
    options: [
      'Public, Private, and Hybrid Policies',
      'AWS Managed Policies, Customer Managed Policies, and Inline Policies',
      'Region, Availability Zone, and Edge Policies',
      'Root, Billing, and Console Policies'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam9',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What is an AWS Managed Policy?',
    options: [
      'A pre-built policy created and maintained by AWS (such as AmazonS3ReadOnlyAccess or AdministratorAccess)',
      'A policy that only works on local laptops',
      'A policy that expires automatically every 30 minutes',
      'A policy that cannot be attached to an IAM Group'
    ],
    correctIndices: [0]
  },
  {
    id: 'iam10',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Why would you choose a Customer Managed Policy instead of an Inline Policy?',
    options: [
      'Because Customer Managed Policies are standalone, reusable across multiple users/groups, and support version control',
      'Because Customer Managed Policies cannot be written in JSON',
      'Because Inline Policies allow Root Account takeover',
      'Because AWS charges extra for Inline Policies'
    ],
    correctIndices: [0]
  },
  {
    id: 'iam11',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What happens to an Inline Policy attached directly to an IAM User if you delete that IAM User?',
    options: [
      'It remains saved in the IAM Policies library for reuse',
      'It is permanently deleted along with that IAM User',
      'It automatically attaches itself to the Root Account',
      'AWS prevents you from deleting the user until 30 days later'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam12',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'In the AWS Management Console, what are the two ways you can create a custom IAM Policy?',
    options: [
      'SQL Query and Python Code',
      'Visual Editor and JSON Editor',
      'HTML Form and CSS Stylesheet',
      'Bash Script and Excel CSV'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam13',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Which field in an IAM JSON policy specifies the policy language version (standard value "2012-10-17")?',
    options: [
      'Revision',
      'Version',
      'SchemaDate',
      'ApiEdition'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam14',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Look at this JSON statement: { "Effect": "Allow", "Action": "s3:GetObject", "Resource": "arn:aws:s3:::project-files/*" }. What does it allow?',
    options: [
      'Terminating all EC2 instances',
      'Reading/downloading objects stored inside the project-files S3 bucket',
      'Creating new IAM Users and Groups',
      'Deleting the AWS account'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam15',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'In an IAM JSON policy, what does "Effect": "Allow", "Action": "ec2:*" mean?',
    options: [
      'Blocks all EC2 operations',
      'Allows all actions within the Amazon EC2 service',
      'Allows only S3 uploads',
      'Allows creating IAM billing alarms only'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam16',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Scenario: User Raj belongs to a Group that allows "s3:*" on all buckets, but Raj also has an Inline Policy with "Effect": "Deny", "Action": "s3:DeleteBucket". What happens when Raj tries to delete a bucket?',
    options: [
      'The bucket is deleted because his Group allows s3:*',
      'The action is DENIED, because an explicit Deny always overrides any Allow',
      'AWS prompts Raj to pick Allow or Deny',
      'Only the EC2 service stops working'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam17',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Which IAM credentials are used for programmatic access via AWS CLI or SDKs rather than signing into the browser Console?',
    options: [
      'Access Key ID and Secret Access Key',
      'Region Name and Availability Zone',
      'Account Alias and Billing ZIP Code',
      'Group Name and Policy ARN'
    ],
    correctIndices: [0]
  },
  {
    id: 'iam18',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What does the Principle of Least Privilege mean in AWS IAM?',
    options: [
      'Giving every employee AdministratorAccess so nothing breaks',
      'Granting only the minimum permissions necessary for a user or group to complete their required tasks',
      'Allowing all IAM Users to view billing credit cards',
      'Sharing one IAM User among 20 employees'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam19',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'Scenario: 5 interns need read-only visibility into EC2 instances for 1 month. What is the safest IAM setup?',
    options: [
      'Share the Root Account credentials with them',
      'Create 5 individual IAM Users, place them in an Interns IAM Group, attach AmazonEC2ReadOnlyAccess, and enforce MFA',
      'Attach AdministratorAccess directly to one shared user',
      'Disable password requirements in IAM'
    ],
    correctIndices: [1]
  },
  {
    id: 'iam20',
    section: 'AWS IAM Service',
    type: 'single',
    question: 'What is the benefit of creating IAM policies with the Visual Editor before switching to the JSON tab?',
    options: [
      'It automatically deploys a Kubernetes cluster',
      'It lets beginners pick Services, Actions, and Resources using dropdowns/checkboxes without syntax errors, and generates clean JSON automatically',
      'It bypasses all explicit Deny rules',
      'It removes the need for IAM Users'
    ],
    correctIndices: [1]
  }
];

const ALL_MCQS = [...CLOUD_MCQS, ...AWS_MCQS, ...IAM_MCQS];

// Section 4: 5 Descriptive Questions × 5 Marks Each = 25 Marks (Trainer-reviewed)
const DESCRIPTIVE_QUESTIONS = [
  {
    id: 'desc1',
    number: 1,
    maxMarks: 5,
    title: 'Why Cloud Providers Came Into Existence',
    question: 'Why did Cloud Computing services and providers like AWS, Microsoft Azure, Google Cloud (GCP), and Oracle Cloud (OCI) come into existence? Write your own opinion and understanding with real-world problems they solved.'
  },
  {
    id: 'desc2',
    number: 2,
    maxMarks: 5,
    title: 'Cloud Service Models: IaaS, PaaS, and SaaS',
    question: 'Explain the following Cloud Service Models in detail with real-world examples:\n1. IaaS (Infrastructure as a Service)\n2. PaaS (Platform as a Service)\n3. SaaS (Software as a Service)'
  },
  {
    id: 'desc3',
    number: 3,
    maxMarks: 5,
    title: 'Need & Purpose of AWS IAM Service',
    question: 'Why do you think we need the IAM (Identity and Access Management) service in AWS? Explain in detail with its purpose, security benefits, and why we create IAM Users instead of sharing the Root Account.'
  },
  {
    id: 'desc4',
    number: 4,
    maxMarks: 5,
    title: 'Authentication vs Authorization',
    question: 'Explain Authentication vs Authorization clearly with examples. How do both work inside AWS IAM when a user signs in and requests access to an AWS service?'
  },
  {
    id: 'desc5',
    number: 5,
    maxMarks: 5,
    title: 'IAM Users, Groups, and Policy Types (JSON & Visual)',
    question: 'Explain IAM Users, IAM Groups, and the types of IAM Policies (AWS Managed, Customer Managed, Inline). Also explain how IAM JSON policies control access using Effect, Action, and Resource.'
  }
];

// Section 5: Final Main Question — 25 Marks (Trainer-reviewed)
const FINAL_MAIN_QUESTION = {
  id: 'final25',
  maxMarks: 25,
  title: 'Scenario Based AWS IAM Question (Most Important — 25 Marks)',
  question:
    'Scenario Based AWS IAM Question\n\n' +
    'Suppose there is a company with a total of 40 employees, divided into three different teams:\n\n' +
    '20 Developers\n' +
    '10 Cloud Engineers\n' +
    '10 DevOps Engineers\n\n' +
    'As an AWS Administrator, I want to provide different AWS permissions to each team based on their roles and responsibilities.\n\n' +
    'For example, I want to assign the following five AWS IAM policies to each group:\n\n' +
    '1. Developers (20 users)\n' +
    'AmazonS3FullAccess\n' +
    'AmazonEC2FullAccess\n' +
    'AWSLambdaFullAccess\n' +
    'AmazonDynamoDBFullAccess\n' +
    'CloudWatchFullAccess\n\n' +
    '2. Cloud Engineers (10 users)\n' +
    'AmazonVPCFullAccess\n' +
    'AmazonEC2FullAccess\n' +
    'AmazonS3FullAccess\n' +
    'IAMReadOnlyAccess\n' +
    'CloudWatchFullAccess\n\n' +
    '3. DevOps Engineers (10 users)\n' +
    'AmazonEKSClusterPolicy\n' +
    'AmazonEC2FullAccess\n' +
    'AmazonS3FullAccess\n' +
    'CloudWatchFullAccess\n' +
    'AWSCodeDeployFullAccess\n\n' +
    'Questions\n\n' +
    '1. How would you create these 40 IAM users in the AWS Management Console?\n' +
    '2. How would you create three separate IAM groups: Developers, Cloud Engineers, and DevOps Engineers?\n' +
    '3. How would you attach the required five IAM policies to each group?\n' +
    '4. How would you add the respective users to their corresponding groups?\n' +
    '5. How would you verify that all users have received the correct permissions?\n' +
    '6. Can you explain the complete process step by step through the AWS Management Console?\n\n' +
    'Expected Answer: Provide a practical, step by step solution explaining which options to select in the AWS Console, where to navigate, and how to configure everything correctly.'
};

function gradeCloudMcqs(mcqAnswers = {}) {
  let cloudScore = 0;
  let awsScore = 0;
  let iamScore = 0;

  for (const q of ALL_MCQS) {
    const raw = mcqAnswers ? mcqAnswers[q.id] : undefined;
    let isCorrect = false;

    if (q.type === 'multi') {
      const selected = Array.isArray(raw)
        ? [...new Set(raw.map(Number).filter(Number.isInteger))].sort((a, b) => a - b)
        : [];
      const expected = [...q.correctIndices].sort((a, b) => a - b);
      isCorrect =
        selected.length === expected.length &&
        selected.every((val, i) => val === expected[i]);
    } else {
      const chosen = raw !== undefined && raw !== null && raw !== '' ? Number(raw) : NaN;
      isCorrect = Number.isInteger(chosen) && chosen === q.correctIndices[0];
    }

    if (isCorrect) {
      if (q.section === 'Cloud Computing') cloudScore += 1;
      else if (q.section === 'AWS Introduction') awsScore += 1;
      else if (q.section === 'AWS IAM Service') iamScore += 1;
    }
  }

  const mcqTotal = cloudScore + awsScore + iamScore; // out of 40
  return {
    cloudScore,
    awsScore,
    iamScore,
    mcqTotal
  };
}

module.exports = {
  CLOUD_EXAM_DURATION_SECONDS,
  CLOUD_MCQS,
  AWS_MCQS,
  IAM_MCQS,
  ALL_MCQS,
  DESCRIPTIVE_QUESTIONS,
  FINAL_MAIN_QUESTION,
  gradeCloudMcqs
};
