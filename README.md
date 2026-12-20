Personal Developer Portfolio

A modern, responsive developer portfolio showcasing projects, technical skills, professional experience, certifications, and achievements. Built with a lightweight frontend, a Node.js API layer, and an integrated AI-powered portfolio assistant.

Overview

This portfolio provides a central place to explore my development journey, technical expertise, projects, and professional background.

It includes an interactive interface, dynamically loaded portfolio data, an AI assistant that answers questions about my profile, and a contact form for professional communication.

Key Features

- Modern UI: Responsive portfolio experience for desktop, tablet, and mobile devices.
- Interactive Hero Section: Animated introduction and visual effects.
- About Me: Professional introduction, education, technical interests, and background.
- Technical Skills: Organized presentation of programming languages, frameworks, and development tools.
- Projects Showcase: Dynamic project cards with descriptions, technologies, links, and screenshots.
- Project Explorer: Search and category-based filtering for projects.
- AI Portfolio Assistant: Built-in conversational assistant that answers questions using portfolio information.
- Experience Timeline: Interactive presentation of professional and learning experiences.
- Certifications: Certification showcase with previews and detailed information.
- Achievements: Highlights of technical accomplishments and activities.
- Contact Form: Server-side contact handling with email delivery.
- Visitor Notifications: Optional notifications when visitors interact with the portfolio.
- Resume Access: Direct access to the downloadable resume.
- Responsive Design: Optimized layouts across different screen sizes.

Technology Stack

Category| Technologies
Frontend| HTML5, CSS3, JavaScript
Backend| Node.js
API| Vercel Serverless Functions
AI Assistant| JavaScript-based retrieval and response engine
AI Integration| Optional OpenAI-compatible LLM API
Data Management| JSON
Email Integration| SMTP / Gmail
Deployment| Vercel
Version Control| Git and GitHub

Project Structure

portfolio/
│
├── api/
│   ├── chat.js
│   ├── config.js
│   ├── contact.js
│   └── visitor.js
│
├── lib/
│   ├── smtp.js
│   └── util.js
│
├── public/
│   ├── assets/
│   │   ├── fonts/
│   │   ├── img/
│   │   ├── projects/
│   │   └── certs/
│   │
│   ├── css/
│   ├── data/
│   │   ├── profile.json
│   │   ├── projects.json
│   │   └── certificates.json
│   │
│   ├── js/
│   │   ├── brain.js
│   │   ├── chat.js
│   │   └── main.js
│   │
│   ├── favicon.svg
│   └── index.html
│
├── scripts/
│   ├── add-project.js
│   ├── add-certificate.js
│   ├── test-brain.js
│   └── brain-suite.js
│
├── .env.example
├── .gitignore
├── package.json
├── server.js
├── vercel.json
└── README.md

Getting Started

Prerequisites

- Node.js 18 or later
- Git
- Visual Studio Code (recommended)

1. Clone the Repository

git clone https://github.com/suryadeeproy/portfolio.git

2. Open the Project

cd portfolio

3. Configure Environment Variables

Create a ".env" file in the root directory using ".env.example" as a reference.

Configure the email settings if you want to enable contact form email delivery.

Never upload your actual ".env" file or private credentials to GitHub.

4. Run the Application

npm start

Open the following address in your browser:

http://localhost:3000

Note: The project uses a lightweight Node.js setup and does not require a separate frontend build process.

AI Portfolio Assistant

The portfolio includes an integrated AI assistant designed to answer questions about the portfolio owner's background and experience.

Capabilities

- Answers questions about technical skills and projects.
- Explains project functionality and technology stacks.
- Provides information about education and certifications.
- Responds to questions about experience and achievements.
- Handles follow-up questions using conversational context.
- Uses portfolio data as its knowledge source.
- Avoids inventing information that is not available in the portfolio.

The built-in assistant uses a JavaScript-based retrieval engine. An optional OpenAI-compatible language model can be configured for more flexible conversational responses.

Contact Form Configuration

The contact form uses a Node.js API and SMTP email delivery.

To enable email functionality, configure the following environment variables:

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-gmail-app-password
MAIL_TO=your-email@gmail.com

Use a Gmail App Password rather than your regular Gmail password.

Keep all credentials private.

Optional AI Model Integration

The assistant can optionally connect to an OpenAI-compatible API provider.

Example configuration:

LLM_API_KEY=your-api-key
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=your-supported-model

The built-in assistant can continue working without an external LLM API key.

Deployment

This project is configured for deployment on Vercel.

Deploy Using Vercel

1. Push the project to GitHub.
2. Sign in to Vercel.
3. Select Add New → Project.
4. Import the portfolio repository.
5. Set the Root Directory to the repository root ("./").
6. Select the appropriate Node.js/Other framework configuration.
7. Leave Build Command and Output Directory empty for this project.
8. Add the required environment variables.
9. Click Deploy.

Vercel automatically handles the API functions inside the "api/" directory.

After deployment, test the portfolio, contact form, and AI assistant.

Updating Portfolio Content

Portfolio information is stored in JSON files, making content updates easier.

Content| File
Personal information and skills| "public/data/profile.json"
Projects| "public/data/projects.json"
Certifications| "public/data/certificates.json"
AI assistant knowledge engine| "public/js/brain.js"
Main website functionality| "public/js/main.js"
Chat interface| "public/js/chat.js"

Adding a New Project

Run:

npm run add-project

Alternatively, update "public/data/projects.json" manually and add the corresponding project screenshots inside:

public/assets/projects/

Adding a Certification

Run:

npm run add-certificate

Alternatively, update "public/data/certificates.json" and add the required certificate assets.

Testing

Test the AI assistant using:

npm run test:brain

Run the assistant regression test suite:

npm run test:suite

Security

- Environment variables are used for sensitive configuration.
- Private API credentials should never be committed.
- Contact endpoints implement server-side validation and rate limiting.
- Email delivery is handled through server-side functionality.
- User-submitted information should be handled securely.

Future Improvements

- Further improvements to AI assistant capabilities.
- Additional project demonstrations and interactive previews.
- Enhanced accessibility and performance.
- More portfolio analytics and visitor insights.
- Additional integrations and functionality.

License

This project is licensed under the MIT License.

Author

Developer Portfolio

GitHub: https://github.com/suryadeeproy

---

Designed and developed to showcase software development, problem-solving, and continuous learning.