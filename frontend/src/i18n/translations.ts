export type Language = "en" | "hi";

export const translations = {
  en: {
    app_title: "RESQ",
    app_subtitle: "Emergency Resource Allocation & Response Platform",
    tagline: "When everything is chaotic, RESQ makes the next action obvious.",
    operational: "OPERATIONAL",
    online: "ONLINE",
    offline: "OFFLINE",
    queued_actions: "queued",
    high_contrast: "ACCESSIBILITY MODE",
    role: "ROLE",
    
    // Roles
    role_commander: "Commander / Admin",
    role_dispatcher: "Dispatcher",
    role_responder: "Field Responder",
    role_resource_mgr: "Resource Manager",
    role_public: "Public Citizen",

    // Navigation
    nav_command: "Command Center",
    nav_report: "Report Emergency",
    nav_track: "Track Request",
    nav_shelters: "Find Shelters",
    nav_alerts: "Live Alerts",
    nav_responders: "Responders",
    nav_resources: "Resources",
    nav_analytics: "Response Analytics",
    nav_audit: "Audit Log",
    nav_ai_copilot: "Free AI Copilot",

    // Emergency Wizard
    wizard_step1_title: "What happened?",
    wizard_step1_desc: "Select the emergency category requiring response.",
    wizard_step2_title: "Where is the emergency?",
    wizard_step2_desc: "Confirm GPS coordinates or search street address.",
    wizard_step3_title: "Tell us more",
    wizard_step3_desc: "Specify affected individuals and urgent accessibility requirements.",
    wizard_step4_title: "Confirm & Request Assistance",
    wizard_step4_desc: "Review information before broadcasting to emergency dispatch.",
    
    // Emergency Categories
    cat_medical: "Medical Emergency",
    cat_fire: "Fire",
    cat_accident: "Road Accident",
    cat_natural: "Natural Disaster",
    cat_missing: "Missing Person",
    cat_infrastructure: "Infrastructure Failure",
    cat_security: "Violence / Security",
    cat_flood: "Flood Emergency",
    cat_earthquake: "Earthquake",
    cat_other: "Other Incident",

    // Actions
    btn_request_help: "REQUEST EMERGENCY ASSISTANCE",
    btn_use_gps: "Use My Current GPS Location",
    btn_view_details: "View Details",
    btn_dispatch: "Dispatch Unit",
    btn_escalate: "Escalate Incident",
    btn_accept: "Accept Assignment",
    btn_arrived: "I Have Arrived (On Scene)",
    btn_resolve: "Mark Incident Resolved",
    btn_directions: "Get Directions",

    // Priority
    p1_critical: "◆ P1 CRITICAL",
    p2_high: "● P2 HIGH",
    p3_medium: "■ P3 MEDIUM",
    p4_low: "○ P4 LOW",

    // KPIs
    kpi_active: "ACTIVE INCIDENTS",
    kpi_critical: "P1 CRITICAL CASES",
    kpi_responders: "ACTIVE RESPONDERS",
    kpi_fleet: "AVAILABLE FLEET",
    kpi_avg_resp: "AVG RESPONSE TIME",
    kpi_shelters: "SHELTER OCCUPANCY"
  },
  hi: {
    app_title: "RESQ",
    app_subtitle: "आपातकालीन संसाधन आवंटन एवं प्रतिक्रिया मंच",
    tagline: "संकट के समय त्वरित और स्पष्ट निर्णय।",
    operational: "सक्रिय (OPERATIONAL)",
    online: "ऑनलाइन",
    offline: "ऑफ़लाइन",
    queued_actions: "कतारबद्ध",
    high_contrast: "सुगमता मोड (High Contrast)",
    role: "भूमिका (Role)",

    // Roles
    role_commander: "कमांड नियंत्रण (Commander)",
    role_dispatcher: "डिस्पैच नियंत्रक (Dispatcher)",
    role_responder: "फील्ड रिस्पॉन्डर (Responder)",
    role_resource_mgr: "संसाधन प्रबंधक (Resource Mgr)",
    role_public: "नागरिक पोर्टल (Public Citizen)",

    // Navigation
    nav_command: "कमांड केंद्र",
    nav_report: "आपातकाल रिपोर्ट करें",
    nav_track: "अनुरोध ट्रैक करें",
    nav_shelters: "राहत आश्रय खोजें",
    nav_alerts: "लाइव अलर्ट",
    nav_responders: "रिस्पॉन्डर्स",
    nav_resources: "संसाधन",
    nav_analytics: "प्रतिक्रिया विश्लेषण",
    nav_audit: "ऑडिट लॉग",
    nav_ai_copilot: "निःशुल्क एआई कोपायलट",

    // Emergency Wizard
    wizard_step1_title: "क्या आपात स्थिति है?",
    wizard_step1_desc: "सहायता के लिए श्रेणी चुनें।",
    wizard_step2_title: "घटना का स्थान कहाँ है?",
    wizard_step2_desc: "जीपीएस या पते की पुष्टि करें।",
    wizard_step3_title: "अतिरिक्त विवरण दें",
    wizard_step3_desc: "प्रभावित व्यक्तियों और विशेष सुगमता आवश्यकताओं का विवरण दें।",
    wizard_step4_title: "पुष्टि करें और सहायता माँगें",
    wizard_step4_desc: "डिस्पैच केंद्र को भेजने से पहले विवरण जांचें।",

    // Emergency Categories
    cat_medical: "चिकित्सा आपातकाल",
    cat_fire: "आग की घटना",
    cat_accident: "सड़क दुर्घटना",
    cat_natural: "प्राकृतिक आपदा",
    cat_missing: "लापता व्यक्ति",
    cat_infrastructure: "बुनियादी ढांचा विफलता",
    cat_security: "सुरक्षा / हिंसा",
    cat_flood: "बाढ़ आपातकाल",
    cat_earthquake: "भूकंप",
    cat_other: "अन्य घटना",

    // Actions
    btn_request_help: "आपातकालीन सहायता का अनुरोध करें",
    btn_use_gps: "मेरे वर्तमान जीपीएस स्थान का उपयोग करें",
    btn_view_details: "विवरण देखें",
    btn_dispatch: "यूनिट डिस्पैच करें",
    btn_escalate: "उच्च प्राथमिकता दें",
    btn_accept: "कार्य स्वीकार करें",
    btn_arrived: "मैं घटना स्थल पर पहुँच गया हूँ",
    btn_resolve: "घटना का समाधान पूर्ण करें",
    btn_directions: "दिशा-निर्देश प्राप्त करें",

    // Priority
    p1_critical: "◆ P1 अत्यंत गंभीर",
    p2_high: "● P2 उच्च प्राथमिकता",
    p3_medium: "■ P3 मध्यम",
    p4_low: "○ P4 सामान्य",

    // KPIs
    kpi_active: "सक्रिय घटनाएँ",
    kpi_critical: "P1 गंभीर मामले",
    kpi_responders: "सक्रिय दल",
    kpi_fleet: "उपलब्ध वाहन",
    kpi_avg_resp: "औसत प्रतिक्रिया समय",
    kpi_shelters: "आश्रय क्षमता भार"
  }
};
