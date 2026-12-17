import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import DashboardScreen from '../screens/DashboardScreen';
import DebtsScreen from '../screens/DebtsScreen';
import AssessmentScreen from '../screens/AssessmentScreen';
import CalculatorsScreen from '../screens/CalculatorsScreen';
import LearnScreen from '../screens/LearnScreen';
import LearnArticleScreen from '../screens/LearnArticleScreen';
import ProfileScreen from '../screens/ProfileScreen';
import AttorneysScreen from '../screens/AttorneysScreen';
import SettlementScreen from '../screens/SettlementScreen';
import QuestionsScreen from '../screens/QuestionsScreen';
import QuestionDetailScreen from '../screens/QuestionDetailScreen';
import CoachingScreen from '../screens/CoachingScreen';
import SiCoachScreen from '../screens/SiCoachScreen';
import DisputesScreen from '../screens/DisputesScreen';
import DisputeRoundScreen from '../screens/DisputeRoundScreen';
import DisputeItemScreen from '../screens/DisputeItemScreen';
import CreditMonitoringScreen from '../screens/CreditMonitoringScreen';
import ReportImportScreen from '../screens/ReportImportScreen';
import ReliefPathsScreen from '../screens/ReliefPathsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { User } from '../services/auth';
import { FEATURES } from '../config/features';
import { colors } from '../theme/colors';

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ResetPassword: { token?: string } | undefined;
};

export type MainStackParamList = {
  Tabs: undefined;
  Assessment: undefined;
  Settlement: undefined;
  Attorneys: undefined;
  Questions: undefined;
  QuestionDetail: { id: string };
  Coaching: undefined;
  Disputes: undefined;
  DisputeRound: { roundId: string };
  DisputeItem: { itemId: string };
  CreditMonitoring: undefined;
  ReportImport: undefined;
  ReliefPaths: undefined;
  Settings: undefined;
};

export type MainTabsParamList = {
  Dashboard: undefined;
  Debts: undefined;
  Calculators: undefined;
  Learn: undefined;
  Coach: undefined;
  Profile: undefined;
};

export type LearnStackParamList = {
  LearnList: undefined;
  Article: { slug: string };
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainStack = createNativeStackNavigator<MainStackParamList>();
const Tab = createBottomTabNavigator<MainTabsParamList>();
const LearnStack = createNativeStackNavigator<LearnStackParamList>();

function AuthNavigator({ setUser }: { setUser: (user: User | null) => void }) {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login">
        {(props) => <LoginScreen {...(props as any)} setUser={setUser} />}
      </AuthStack.Screen>
      <AuthStack.Screen name="Register">
        {(props) => <RegisterScreen {...(props as any)} setUser={setUser} />}
      </AuthStack.Screen>
      <AuthStack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </AuthStack.Navigator>
  );
}

function MainStackScreen({ user, setUser }: { user: User | null; setUser: (user: User | null) => void }) {
  return (
    <MainStack.Navigator screenOptions={{ headerShown: false }}>
      <MainStack.Screen name="Tabs">
        {(props) => <MainTabs {...(props as any)} user={user} setUser={setUser} />}
      </MainStack.Screen>
      <MainStack.Screen name="Assessment" component={AssessmentScreen} />
      <MainStack.Screen name="Settlement" component={SettlementScreen} />
      <MainStack.Screen name="Attorneys" component={AttorneysScreen} options={{ headerShown: true, title: 'Attorneys' }} />
      <MainStack.Screen name="Questions" component={QuestionsScreen} options={{ headerShown: true, title: 'Community Q&A' }} />
      <MainStack.Screen name="QuestionDetail" component={QuestionDetailScreen} options={{ headerShown: true, title: 'Question' }} />
      {FEATURES.coaching && (
        <MainStack.Screen name="Coaching" component={CoachingScreen} options={{ headerShown: true, title: 'Coaching' }} />
      )}
      <MainStack.Screen name="Disputes" component={DisputesScreen} options={{ headerShown: true, title: 'Dispute Center' }} />
      <MainStack.Screen name="DisputeRound" component={DisputeRoundScreen} options={{ headerShown: true, title: 'Dispute Round' }} />
      <MainStack.Screen name="DisputeItem" component={DisputeItemScreen} options={{ headerShown: true, title: 'Dispute Item' }} />
      <MainStack.Screen name="CreditMonitoring" component={CreditMonitoringScreen} options={{ headerShown: true, title: 'Credit Monitoring' }} />
      <MainStack.Screen name="ReportImport" component={ReportImportScreen} options={{ headerShown: true, title: 'Import Report' }} />
      <MainStack.Screen name="ReliefPaths" component={ReliefPathsScreen} options={{ headerShown: true, title: 'Relief Options' }} />
      <MainStack.Screen name="Settings">
        {(props) => <SettingsScreen {...(props as any)} user={user} setUser={setUser} />}
      </MainStack.Screen>
    </MainStack.Navigator>
  );
}

function LearnStackScreen() {
  return (
    <LearnStack.Navigator screenOptions={{ headerShown: true }}>
      <LearnStack.Screen name="LearnList" component={LearnScreen} options={{ title: 'Learn' }} />
      <LearnStack.Screen name="Article" component={LearnArticleScreen} options={{ title: 'Article' }} />
    </LearnStack.Navigator>
  );
}

function MainTabs({ user, setUser }: { user: User | null; setUser: (user: User | null) => void }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.slate,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} />,
        }}
      >
        {(props) => <DashboardScreen {...(props as any)} user={user} />}
      </Tab.Screen>
      <Tab.Screen
        name="Debts"
        component={DebtsScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Ionicons name="wallet" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Calculators"
        component={CalculatorsScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Ionicons name="calculator" color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Learn"
        options={{
          tabBarLabel: 'Learn',
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="book" color={color} size={size} />,
        }}
      >
        {(props) => <LearnStackScreen {...(props as any)} />}
      </Tab.Screen>
      {FEATURES.coaching && (
        <Tab.Screen
          name="Coach"
          options={{
            tabBarLabel: 'SI Coach',
            title: 'SI Coach',
            tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" color={color} size={size} />,
          }}
        >
          {(props) => <SiCoachScreen {...(props as any)} user={user} setUser={setUser} />}
        </Tab.Screen>
      )}
      <Tab.Screen
        name="Profile"
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" color={color} size={size} />,
        }}
      >
        {(props) => <ProfileScreen {...(props as any)} user={user} setUser={setUser} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

interface AppNavigatorProps {
  user: User | null;
  setUser: (user: User | null) => void;
}

export default function AppNavigator({ user, setUser }: AppNavigatorProps) {
  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      {user ? (
        <RootStack.Screen name="Main">
          {(props) => <MainStackScreen {...(props as any)} user={user} setUser={setUser} />}
        </RootStack.Screen>
      ) : (
        <RootStack.Screen name="Auth">
          {(props) => <AuthNavigator {...(props as any)} setUser={setUser} />}
        </RootStack.Screen>
      )}
    </RootStack.Navigator>
  );
}
